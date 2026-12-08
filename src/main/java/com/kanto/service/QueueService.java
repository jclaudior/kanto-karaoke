package com.kanto.service;

import com.kanto.domain.*;
import com.kanto.dto.QueueDtos.*;
import com.kanto.dto.RealtimeEvent;
import com.kanto.dto.YouTubeDtos.YouTubeVideoResult;
import com.kanto.exception.ApiException;
import com.kanto.repository.GroupSettingsRepository;
import com.kanto.repository.KaraokeGroupRepository;
import com.kanto.repository.QueueItemRepository;
import com.kanto.security.GroupAuthorizationService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class QueueService {

    private final KaraokeGroupRepository groupRepository;
    private final GroupSettingsRepository settingsRepository;
    private final QueueItemRepository queueItemRepository;
    private final GroupAuthorizationService authorizationService;
    private final AuditLogService auditLogService;
    private final RealtimeEventService realtimeEventService;
    private final YouTubeSearchService youTubeSearchService;

    public QueueService(
            KaraokeGroupRepository groupRepository,
            GroupSettingsRepository settingsRepository,
            QueueItemRepository queueItemRepository,
            GroupAuthorizationService authorizationService,
            AuditLogService auditLogService,
            RealtimeEventService realtimeEventService,
            YouTubeSearchService youTubeSearchService
    ) {
        this.groupRepository = groupRepository;
        this.settingsRepository = settingsRepository;
        this.queueItemRepository = queueItemRepository;
        this.authorizationService = authorizationService;
        this.auditLogService = auditLogService;
        this.realtimeEventService = realtimeEventService;
        this.youTubeSearchService = youTubeSearchService;
    }

    @Transactional(readOnly = true)
    public QueueStateResponse getQueueState(Long groupId, Long userId, QueueMode mode) {
        GroupMember membership = authorizationService.requireMembership(groupId, userId);
        return buildQueueState(membership.getGroup(), safeMode(mode));
    }

    @Transactional
    public QueueStateResponse addSong(Long groupId, Long userId, AddQueueItemRequest request, QueueMode mode) {
        QueueMode queueType = safeMode(mode);
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        KaraokeGroup group = lockGroup(groupId);
        GroupSettings settings = settingsRepository.findByGroupId(groupId)
                .orElseThrow(() -> ApiException.notFound("Configurações do grupo não encontradas."));

        String cleanVideoId = request.videoId().trim();
        if (!settings.isAllowDuplicateSongs()) {
            boolean duplicate = queueItemRepository.existsByGroupIdAndQueueTypeAndVideoIdAndStatusIn(
                    groupId,
                    queueType,
                    cleanVideoId,
                    List.of(QueueItemStatus.WAITING, QueueItemStatus.PLAYING)
            );
            if (duplicate) {
                throw ApiException.conflict("DUPLICATE_SONG", "Esta música já está na fila ativa deste grupo.");
            }
        }

        if (settings.getMaxPendingSongsPerUser() > 0) {
            long userPending = queueItemRepository.countByGroupIdAndQueueTypeAndRequestedByIdAndStatus(
                    groupId, queueType, userId, QueueItemStatus.WAITING
            );
            if (userPending >= settings.getMaxPendingSongsPerUser()) {
                throw ApiException.badRequest(
                        "PENDING_LIMIT_REACHED",
                        "Você atingiu o limite de " + settings.getMaxPendingSongsPerUser() + " músicas pendentes na fila."
                );
            }
        }

        List<QueueItem> waiting = queueItemRepository.findByGroupIdAndQueueTypeAndStatusOrdered(
                groupId, queueType, QueueItemStatus.WAITING
        );
        int nextPosition = waiting.size() + 1;

        QueueItem item = new QueueItem();
        item.setGroup(group);
        item.setQueueType(queueType);
        item.setVideoId(cleanVideoId);
        item.setTitle(request.title().trim());
        item.setThumbnailUrl(request.thumbnailUrl().trim());
        item.setChannelTitle(request.channelTitle().trim());
        item.setDurationSeconds(request.durationSeconds());
        item.setRequestedBy(member.getUser());
        item.setPosition(nextPosition);
        item.setStatus(QueueItemStatus.WAITING);
        item = queueItemRepository.save(item);

        group.incrementQueueVersion();
        groupRepository.save(group);

        String modeLabel = queueType == QueueMode.PLAYLIST ? "na Playlist" : "no Karaokê";
        auditLogService.record(
                group,
                member.getUser(),
                AuditAction.SONG_ADDED,
                member.getUser().getDisplayName() + " adicionou \"" + item.getTitle() + "\" " + modeLabel + ".",
                "Adicionada na posição " + nextPosition + ".",
                null,
                snapshotItem(item)
        );

        QueueStateResponse state = buildQueueState(group, queueType);
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "SONG_ADDED",
                        groupId,
                        group.getQueueVersion(),
                        member.getUser().getDisplayName(),
                        member.getUser().getDisplayName() + " adicionou \"" + item.getTitle() + "\" " + modeLabel + ".",
                        state
                )
        );
        return state;
    }

    @Transactional
    public ImportPlaylistResponse importYouTubePlaylist(Long groupId, Long userId, String url, QueueMode mode) {
        QueueMode queueType = safeMode(mode);
        GroupMember member = authorizationService.requireMembership(groupId, userId);

        List<YouTubeVideoResult> videos = youTubeSearchService.resolvePlaylistByUrl(groupId, userId, url, 50);
        if (videos.isEmpty()) {
            throw ApiException.badRequest("NO_EMBEDDABLE_VIDEOS", "Nenhum vídeo incorporável foi encontrado nesta playlist.");
        }

        KaraokeGroup group = lockGroup(groupId);
        GroupSettings settings = settingsRepository.findByGroupId(groupId)
                .orElseThrow(() -> ApiException.notFound("Configurações do grupo não encontradas."));

        List<QueueItem> waiting = queueItemRepository.findByGroupIdAndQueueTypeAndStatusOrdered(
                groupId, queueType, QueueItemStatus.WAITING
        );
        int nextPosition = waiting.size() + 1;

        long userPending = queueItemRepository.countByGroupIdAndQueueTypeAndRequestedByIdAndStatus(
                groupId, queueType, userId, QueueItemStatus.WAITING
        );
        int maxPerUser = settings.getMaxPendingSongsPerUser();

        List<QueueItem> toSave = new ArrayList<>();
        Set<String> seenInBatch = new HashSet<>();
        int skipped = 0;

        for (YouTubeVideoResult video : videos) {
            if (maxPerUser > 0 && (userPending + toSave.size()) >= maxPerUser) {
                skipped++;
                continue;
            }
            if (!settings.isAllowDuplicateSongs()) {
                boolean exists = seenInBatch.contains(video.videoId()) ||
                        queueItemRepository.existsByGroupIdAndQueueTypeAndVideoIdAndStatusIn(
                                groupId,
                                queueType,
                                video.videoId(),
                                List.of(QueueItemStatus.WAITING, QueueItemStatus.PLAYING)
                        );
                if (exists) {
                    skipped++;
                    continue;
                }
            }
            seenInBatch.add(video.videoId());

            QueueItem item = new QueueItem();
            item.setGroup(group);
            item.setQueueType(queueType);
            item.setVideoId(video.videoId());
            item.setTitle(video.title().length() > 255 ? video.title().substring(0, 255) : video.title());
            item.setThumbnailUrl(video.thumbnailUrl());
            item.setChannelTitle(video.channelTitle().length() > 180 ? video.channelTitle().substring(0, 180) : video.channelTitle());
            item.setDurationSeconds(video.durationSeconds());
            item.setRequestedBy(member.getUser());
            item.setPosition(nextPosition++);
            item.setStatus(QueueItemStatus.WAITING);
            toSave.add(item);
        }

        if (!toSave.isEmpty()) {
            queueItemRepository.saveAll(toSave);
            group.incrementQueueVersion();
            groupRepository.save(group);

            String modeLabel = queueType == QueueMode.PLAYLIST ? "na Playlist" : "no Karaokê";
            auditLogService.record(
                    group,
                    member.getUser(),
                    AuditAction.SONG_ADDED,
                    member.getUser().getDisplayName() + " importou " + toSave.size() + " música(s) de uma playlist do YouTube " + modeLabel + ".",
                    skipped > 0 ? skipped + " vídeo(s) ignorado(s) (duplicados ou limite)." : null,
                    null,
                    Map.of("addedCount", toSave.size(), "skippedCount", skipped, "queueType", queueType.name())
            );
        }

        QueueStateResponse state = buildQueueState(group, queueType);
        if (!toSave.isEmpty()) {
            realtimeEventService.publishAfterCommit(
                    groupId,
                    RealtimeEvent.of(
                            "QUEUE_UPDATED",
                            groupId,
                            group.getQueueVersion(),
                            member.getUser().getDisplayName(),
                            member.getUser().getDisplayName() + " importou " + toSave.size() + " música(s) do YouTube.",
                            state
                    )
            );
        }
        return new ImportPlaylistResponse(toSave.size(), skipped, state);
    }

    @Transactional
    public QueueStateResponse seedChurrascoPlaylist(Long groupId, Long userId) {
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        KaraokeGroup group = lockGroup(groupId);
        seedChurrascoIfEmptyInternal(group, member.getUser(), true);
        QueueStateResponse state = buildQueueState(group, QueueMode.PLAYLIST);
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "QUEUE_UPDATED",
                        groupId,
                        group.getQueueVersion(),
                        member.getUser().getDisplayName(),
                        "Playlist de Churrasco carregada!",
                        state
                )
        );
        return state;
    }

    @Transactional
    public QueueStateResponse removeSong(Long groupId, Long userId, Long itemId) {
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        KaraokeGroup group = lockGroup(groupId);

        QueueItem item = queueItemRepository.findByIdAndGroupId(itemId, groupId)
                .orElseThrow(() -> ApiException.notFound("Música não encontrada na fila."));

        QueueMode queueType = item.getQueueType();

        if (item.getStatus() != QueueItemStatus.WAITING) {
            throw ApiException.badRequest("CANNOT_REMOVE_ITEM", "Apenas músicas pendentes podem ser removidas da fila.");
        }

        boolean isOwner = item.getRequestedBy().getId().equals(userId);
        boolean isAdmin = member.getRole() == GroupRole.ADMIN;
        if (!isOwner && !isAdmin) {
            throw ApiException.forbidden("Você só pode remover suas próprias músicas pendentes.");
        }

        Map<String, Object> before = snapshotItem(item);
        item.setStatus(QueueItemStatus.REMOVED);
        item.setPosition(0);
        queueItemRepository.save(item);

        compactWaitingPositions(groupId, queueType);
        group.incrementQueueVersion();
        groupRepository.save(group);

        auditLogService.record(
                group,
                member.getUser(),
                AuditAction.SONG_REMOVED,
                member.getUser().getDisplayName() + " removeu \"" + item.getTitle() + "\".",
                isOwner ? "Removida pelo próprio solicitante." : "Removida pelo administrador.",
                before,
                snapshotItem(item)
        );

        QueueStateResponse state = buildQueueState(group, queueType);
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "SONG_REMOVED",
                        groupId,
                        group.getQueueVersion(),
                        member.getUser().getDisplayName(),
                        member.getUser().getDisplayName() + " removeu \"" + item.getTitle() + "\".",
                        state
                )
        );
        return state;
    }

    @Transactional
    public QueueStateResponse reorderQueue(Long groupId, Long userId, ReorderQueueRequest request, QueueMode mode) {
        QueueMode queueType = safeMode(mode);
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        KaraokeGroup group = lockGroup(groupId);

        GroupSettings settings = settingsRepository.findByGroupId(groupId)
                .orElseThrow(() -> ApiException.notFound("Configurações do grupo não encontradas."));
        if (!settings.isAllowParticipantReorder() && member.getRole() != GroupRole.ADMIN) {
            throw ApiException.forbidden("A reorganização da fila está restrita aos administradores neste grupo.");
        }

        if (group.getQueueVersion() != request.expectedVersion()) {
            throw ApiException.conflict(
                    "QUEUE_VERSION_CONFLICT",
                    "A fila foi alterada por outro participante durante a sua edição. Atualize a fila antes de salvar novamente.",
                    Map.of("currentVersion", group.getQueueVersion())
            );
        }

        List<QueueItem> currentWaiting = queueItemRepository.findByGroupIdAndQueueTypeAndStatusOrdered(
                groupId, queueType, QueueItemStatus.WAITING
        );
        List<Long> requestedIds = request.orderedItemIds();

        Set<Long> uniqueRequested = new LinkedHashSet<>(requestedIds);
        if (uniqueRequested.size() != requestedIds.size() || uniqueRequested.size() != currentWaiting.size()) {
            throw ApiException.badRequest(
                    "INVALID_REORDER_SET",
                    "A lista enviada não corresponde às músicas pendentes atuais da fila."
            );
        }

        Map<Long, QueueItem> waitingById = currentWaiting.stream()
                .collect(Collectors.toMap(QueueItem::getId, Function.identity()));
        if (!waitingById.keySet().equals(uniqueRequested)) {
            throw ApiException.badRequest(
                    "INVALID_REORDER_SET",
                    "A lista enviada contém músicas inválidas ou em reprodução."
            );
        }

        List<Map<String, Object>> beforeSnapshot = currentWaiting.stream().map(this::snapshotItem).toList();
        Map<Long, Integer> oldPositions = new HashMap<>();
        for (int i = 0; i < currentWaiting.size(); i++) {
            oldPositions.put(currentWaiting.get(i).getId(), i + 1);
        }

        List<QueueItem> reordered = new ArrayList<>(requestedIds.size());
        for (int i = 0; i < requestedIds.size(); i++) {
            QueueItem item = waitingById.get(requestedIds.get(i));
            item.setPosition(i + 1);
            reordered.add(item);
        }
        queueItemRepository.saveAll(reordered);

        List<Map<String, Object>> afterSnapshot = reordered.stream().map(this::snapshotItem).toList();
        String movementDetails = describeReorderMovements(oldPositions, reordered);

        group.incrementQueueVersion();
        groupRepository.save(group);

        String modeLabel = queueType == QueueMode.PLAYLIST ? " (Playlist)" : "";
        auditLogService.record(
                group,
                member.getUser(),
                AuditAction.QUEUE_REORDERED,
                member.getUser().getDisplayName() + " reorganizou a fila" + modeLabel + ".",
                movementDetails,
                beforeSnapshot,
                afterSnapshot
        );

        QueueStateResponse state = buildQueueState(group, queueType);
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "QUEUE_REORDERED",
                        groupId,
                        group.getQueueVersion(),
                        member.getUser().getDisplayName(),
                        member.getUser().getDisplayName() + " reorganizou a fila" + modeLabel + ".",
                        state
                )
        );
        return state;
    }

    @Transactional
    public QueueStateResponse startPlayback(Long groupId, Long userId, QueueMode mode) {
        QueueMode queueType = safeMode(mode);
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        KaraokeGroup group = lockGroup(groupId);

        Optional<QueueItem> alreadyPlaying = queueItemRepository.findCurrentPlaying(groupId, queueType);
        if (alreadyPlaying.isPresent()) {
            return buildQueueState(group, queueType);
        }

        // Auto-seed default Churrasco playlist when starting an empty Playlist!
        if (queueType == QueueMode.PLAYLIST) {
            seedChurrascoIfEmptyInternal(group, member.getUser(), false);
        }

        QueueItem started = promoteNextWaiting(group, queueType, member.getUser());
        if (started == null) {
            return buildQueueState(group, queueType);
        }

        group.incrementQueueVersion();
        groupRepository.save(group);

        QueueStateResponse state = buildQueueState(group, queueType);
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "SONG_STARTED",
                        groupId,
                        group.getQueueVersion(),
                        member.getUser().getDisplayName(),
                        "Tocando agora: \"" + started.getTitle() + "\".",
                        state
                )
        );
        return state;
    }

    @Transactional
    public QueueStateResponse finishSong(Long groupId, Long userId, Long itemId) {
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        KaraokeGroup group = lockGroup(groupId);

        QueueItem item = queueItemRepository.findByIdAndGroupId(itemId, groupId)
                .orElseThrow(() -> ApiException.notFound("Música não encontrada."));

        QueueMode queueType = item.getQueueType();

        if (item.getStatus() != QueueItemStatus.PLAYING) {
            return buildQueueState(group, queueType);
        }

        Map<String, Object> before = snapshotItem(item);
        item.setStatus(QueueItemStatus.PLAYED);
        item.setFinishedAt(Instant.now());
        queueItemRepository.save(item);

        auditLogService.record(
                group,
                member.getUser(),
                AuditAction.PLAYBACK_FINISHED,
                "Reprodução finalizada: \"" + item.getTitle() + "\".",
                "Solicitada por " + item.getRequestedBy().getDisplayName() + ".",
                before,
                snapshotItem(item)
        );

        // If Playlist runs empty, auto-reseed Churrasco defaults so ambient music never dies!
        if (queueType == QueueMode.PLAYLIST) {
            seedChurrascoIfEmptyInternal(group, member.getUser(), false);
        }

        QueueItem next = promoteNextWaiting(group, queueType, member.getUser());

        group.incrementQueueVersion();
        groupRepository.save(group);

        QueueStateResponse state = buildQueueState(group, queueType);
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "SONG_FINISHED",
                        groupId,
                        group.getQueueVersion(),
                        member.getUser().getDisplayName(),
                        next != null
                                ? "\"" + item.getTitle() + "\" finalizada. Próxima: \"" + next.getTitle() + "\"."
                                : "\"" + item.getTitle() + "\" finalizada.",
                        state
                )
        );
        return state;
    }

    @Transactional
    public QueueStateResponse skipCurrentSong(Long groupId, Long userId, QueueMode mode) {
        QueueMode queueType = safeMode(mode);
        GroupMember admin = authorizationService.requireAdmin(groupId, userId);
        KaraokeGroup group = lockGroup(groupId);

        Optional<QueueItem> currentOpt = queueItemRepository.findCurrentPlaying(groupId, queueType);
        if (currentOpt.isPresent()) {
            QueueItem current = currentOpt.get();
            Map<String, Object> before = snapshotItem(current);
            current.setStatus(QueueItemStatus.PLAYED);
            current.setFinishedAt(Instant.now());
            queueItemRepository.save(current);

            auditLogService.record(
                    group,
                    admin.getUser(),
                    AuditAction.SONG_SKIPPED,
                    admin.getUser().getDisplayName() + " pulou \"" + current.getTitle() + "\".",
                    "Solicitada por " + current.getRequestedBy().getDisplayName() + ".",
                    before,
                    snapshotItem(current)
            );
        }

        QueueItem next = promoteNextWaiting(group, queueType, admin.getUser());
        group.incrementQueueVersion();
        groupRepository.save(group);

        QueueStateResponse state = buildQueueState(group, queueType);
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "SONG_SKIPPED",
                        groupId,
                        group.getQueueVersion(),
                        admin.getUser().getDisplayName(),
                        next != null
                                ? admin.getUser().getDisplayName() + " pulou a música. Tocando agora: \"" + next.getTitle() + "\"."
                                : admin.getUser().getDisplayName() + " pulou a música atual.",
                        state
                )
        );
        return state;
    }

    @Transactional
    public QueueStateResponse restartCurrentSong(Long groupId, Long userId, QueueMode mode) {
        QueueMode queueType = safeMode(mode);
        GroupMember admin = authorizationService.requireAdmin(groupId, userId);
        KaraokeGroup group = lockGroup(groupId);

        QueueItem current = queueItemRepository.findCurrentPlaying(groupId, queueType)
                .orElseThrow(() -> ApiException.badRequest("NO_PLAYING_SONG", "Nenhuma música está tocando no momento."));

        current.setStartedAt(Instant.now());
        queueItemRepository.save(current);

        group.incrementQueueVersion();
        groupRepository.save(group);

        auditLogService.record(
                group,
                admin.getUser(),
                AuditAction.PLAYBACK_STARTED,
                admin.getUser().getDisplayName() + " reiniciou \"" + current.getTitle() + "\".",
                "Solicitada por " + current.getRequestedBy().getDisplayName() + ".",
                snapshotItem(current),
                snapshotItem(current)
        );

        QueueStateResponse state = buildQueueState(group, queueType);
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "SONG_RESTARTED",
                        groupId,
                        group.getQueueVersion(),
                        admin.getUser().getDisplayName(),
                        admin.getUser().getDisplayName() + " reiniciou \"" + current.getTitle() + "\".",
                        state
                )
        );
        return state;
    }

    @Transactional
    public QueueStateResponse playNow(Long groupId, Long userId, Long itemId) {
        GroupMember actor = authorizationService.requireMembership(groupId, userId);
        KaraokeGroup group = lockGroup(groupId);

        QueueItem target = queueItemRepository.findByIdAndGroupId(itemId, groupId)
                .orElseThrow(() -> ApiException.notFound("Música não encontrada na fila."));

        QueueMode queueType = target.getQueueType();
        if (queueType == QueueMode.KARAOKE && actor.getRole() != GroupRole.ADMIN) {
            throw ApiException.forbidden("Apenas administradores podem realizar esta ação.");
        }

        if (target.getStatus() == QueueItemStatus.PLAYING) {
            return buildQueueState(group, queueType);
        }
        if (target.getStatus() != QueueItemStatus.WAITING) {
            throw ApiException.badRequest("CANNOT_PLAY_ITEM", "Apenas músicas pendentes podem ser iniciadas agora.");
        }

        Optional<QueueItem> currentOpt = queueItemRepository.findCurrentPlaying(groupId, queueType);
        if (currentOpt.isPresent()) {
            QueueItem current = currentOpt.get();
            Map<String, Object> beforeCurrent = snapshotItem(current);
            current.setStatus(QueueItemStatus.PLAYED);
            current.setFinishedAt(Instant.now());
            queueItemRepository.save(current);

            auditLogService.record(
                    group,
                    actor.getUser(),
                    AuditAction.SONG_SKIPPED,
                    actor.getUser().getDisplayName() + " pulou \"" + current.getTitle() + "\" para tocar \"" + target.getTitle() + "\".",
                    "Solicitada por " + current.getRequestedBy().getDisplayName() + ".",
                    beforeCurrent,
                    snapshotItem(current)
            );
        }

        Map<String, Object> beforeTarget = snapshotItem(target);
        target.setStatus(QueueItemStatus.PLAYING);
        target.setPosition(0);
        target.setStartedAt(Instant.now());
        queueItemRepository.save(target);

        compactWaitingPositions(groupId, queueType);
        group.incrementQueueVersion();
        groupRepository.save(group);

        auditLogService.record(
                group,
                actor.getUser(),
                AuditAction.PLAYBACK_STARTED,
                actor.getUser().getDisplayName() + " colocou \"" + target.getTitle() + "\" para tocar agora.",
                "Solicitada por " + target.getRequestedBy().getDisplayName() + ".",
                beforeTarget,
                snapshotItem(target)
        );

        QueueStateResponse state = buildQueueState(group, queueType);
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "SONG_STARTED",
                        groupId,
                        group.getQueueVersion(),
                        actor.getUser().getDisplayName(),
                        "Tocando agora: \"" + target.getTitle() + "\".",
                        state
                )
        );
        return state;
    }

    @Transactional
    public QueueStateResponse reportPlaybackError(Long groupId, Long userId, Long itemId, ReportPlaybackErrorRequest request) {
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        KaraokeGroup group = lockGroup(groupId);

        QueueItem item = queueItemRepository.findByIdAndGroupId(itemId, groupId)
                .orElseThrow(() -> ApiException.notFound("Música não encontrada."));

        QueueMode queueType = item.getQueueType();

        if (item.getStatus() != QueueItemStatus.PLAYING) {
            return buildQueueState(group, queueType);
        }

        String reason = (request != null && request.reason() != null && !request.reason().isBlank())
                ? request.reason().trim()
                : "Vídeo indisponível para incorporação no player.";

        Map<String, Object> before = snapshotItem(item);
        item.setStatus(QueueItemStatus.ERROR);
        item.setErrorReason(reason);
        item.setFinishedAt(Instant.now());
        queueItemRepository.save(item);

        auditLogService.record(
                group,
                member.getUser(),
                AuditAction.PLAYBACK_ERROR,
                "Erro ao reproduzir \"" + item.getTitle() + "\".",
                reason,
                before,
                snapshotItem(item)
        );

        // In Playlist ambient mode, auto-advance on video error so background music never stalls
        if (queueType == QueueMode.PLAYLIST) {
            promoteNextWaiting(group, queueType, member.getUser());
        }

        group.incrementQueueVersion();
        groupRepository.save(group);

        QueueStateResponse state = buildQueueState(group, queueType);
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "QUEUE_UPDATED",
                        groupId,
                        group.getQueueVersion(),
                        member.getUser().getDisplayName(),
                        "Falha ao reproduzir \"" + item.getTitle() + "\": " + reason,
                        state
                )
        );
        return state;
    }

    @Transactional
    public QueueStateResponse clearQueue(Long groupId, Long userId, QueueMode mode) {
        return clearQueue(groupId, userId, mode, false);
    }

    @Transactional
    public QueueStateResponse clearQueue(Long groupId, Long userId, QueueMode mode, boolean includeCurrent) {
        QueueMode queueType = safeMode(mode);
        GroupMember actor = authorizationService.requireMembership(groupId, userId);
        if (queueType == QueueMode.KARAOKE && actor.getRole() != GroupRole.ADMIN) {
            throw ApiException.forbidden("Apenas administradores podem realizar esta ação.");
        }
        KaraokeGroup group = lockGroup(groupId);

        List<QueueItem> toRemove = new ArrayList<>();
        if (includeCurrent) {
            queueItemRepository.findCurrentPlaying(groupId, queueType).ifPresent(toRemove::add);
        }
        List<QueueItem> waiting = queueItemRepository.findByGroupIdAndQueueTypeAndStatusOrdered(
                groupId, queueType, QueueItemStatus.WAITING
        );
        toRemove.addAll(waiting);

        if (toRemove.isEmpty()) {
            return buildQueueState(group, queueType);
        }

        List<Map<String, Object>> before = toRemove.stream().map(this::snapshotItem).toList();
        Instant now = Instant.now();
        for (QueueItem item : toRemove) {
            if (item.getStatus() == QueueItemStatus.PLAYING) {
                item.setFinishedAt(now);
            }
            item.setStatus(QueueItemStatus.REMOVED);
            item.setPosition(0);
        }
        queueItemRepository.saveAll(toRemove);

        group.incrementQueueVersion();
        groupRepository.save(group);

        String modeLabel = queueType == QueueMode.PLAYLIST ? "a Playlist" : "a fila do Karaokê";
        String summary = includeCurrent
                ? actor.getUser().getDisplayName() + " esvaziou " + modeLabel + "."
                : actor.getUser().getDisplayName() + " limpou a fila pendente " + (queueType == QueueMode.PLAYLIST ? "da Playlist" : "do Karaokê") + ".";
        auditLogService.record(
                group,
                actor.getUser(),
                AuditAction.QUEUE_CLEARED,
                summary,
                toRemove.size() + " música(s) removida(s).",
                before,
                List.of()
        );

        QueueStateResponse state = buildQueueState(group, queueType);
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "QUEUE_UPDATED",
                        groupId,
                        group.getQueueVersion(),
                        actor.getUser().getDisplayName(),
                        summary,
                        state
                )
        );
        return state;
    }

    private void seedChurrascoIfEmptyInternal(KaraokeGroup group, User actor, boolean appendIfNotEmpty) {
        List<QueueItem> existingWaiting = queueItemRepository.findByGroupIdAndQueueTypeAndStatusOrdered(
                group.getId(), QueueMode.PLAYLIST, QueueItemStatus.WAITING
        );
        if (!appendIfNotEmpty && !existingWaiting.isEmpty()) {
            return;
        }

        List<YouTubeVideoResult> defaults = youTubeSearchService.resolveDefaultChurrascoPlaylist();
        int nextPos = existingWaiting.size() + 1;
        List<QueueItem> toSave = new ArrayList<>();

        for (YouTubeVideoResult track : defaults) {
            boolean alreadyActive = queueItemRepository.existsByGroupIdAndQueueTypeAndVideoIdAndStatusIn(
                    group.getId(),
                    QueueMode.PLAYLIST,
                    track.videoId(),
                    List.of(QueueItemStatus.WAITING, QueueItemStatus.PLAYING)
            );
            if (alreadyActive) continue;

            QueueItem item = new QueueItem();
            item.setGroup(group);
            item.setQueueType(QueueMode.PLAYLIST);
            item.setVideoId(track.videoId());
            item.setTitle(track.title());
            item.setThumbnailUrl(track.thumbnailUrl());
            item.setChannelTitle(track.channelTitle());
            item.setDurationSeconds(track.durationSeconds());
            item.setRequestedBy(actor);
            item.setPosition(nextPos++);
            item.setStatus(QueueItemStatus.WAITING);
            toSave.add(item);
        }

        if (!toSave.isEmpty()) {
            queueItemRepository.saveAll(toSave);
            group.incrementQueueVersion();
            groupRepository.save(group);
            auditLogService.record(
                    group,
                    actor,
                    AuditAction.SONG_ADDED,
                    "Playlist padrão de Churrasco carregada (" + toSave.size() + " músicas).",
                    "Pagode, Sertanejo e Samba prontos para som ambiente.",
                    null,
                    Map.of("addedCount", toSave.size(), "queueType", "PLAYLIST")
            );
        }
    }

    private KaraokeGroup lockGroup(Long groupId) {
        return groupRepository.findByIdForUpdate(groupId)
                .orElseThrow(() -> ApiException.notFound("Grupo não encontrado."));
    }

    private QueueMode safeMode(QueueMode mode) {
        return mode == null ? QueueMode.KARAOKE : mode;
    }

    private QueueItem promoteNextWaiting(KaraokeGroup group, QueueMode queueType, User actor) {
        List<QueueItem> waiting = queueItemRepository.findByGroupIdAndQueueTypeAndStatusOrdered(
                group.getId(), queueType, QueueItemStatus.WAITING
        );
        if (waiting.isEmpty()) {
            return null;
        }
        QueueItem next = waiting.get(0);
        next.setStatus(QueueItemStatus.PLAYING);
        next.setPosition(0);
        next.setStartedAt(Instant.now());
        queueItemRepository.save(next);

        for (int i = 1; i < waiting.size(); i++) {
            waiting.get(i).setPosition(i);
        }
        if (waiting.size() > 1) {
            queueItemRepository.saveAll(waiting.subList(1, waiting.size()));
        }

        auditLogService.record(
                group,
                actor,
                AuditAction.PLAYBACK_STARTED,
                "Reprodução iniciada: \"" + next.getTitle() + "\".",
                "Solicitada por " + next.getRequestedBy().getDisplayName() + ".",
                null,
                snapshotItem(next)
        );
        return next;
    }

    private void compactWaitingPositions(Long groupId, QueueMode queueType) {
        List<QueueItem> waiting = queueItemRepository.findByGroupIdAndQueueTypeAndStatusOrdered(
                groupId, queueType, QueueItemStatus.WAITING
        );
        for (int i = 0; i < waiting.size(); i++) {
            waiting.get(i).setPosition(i + 1);
        }
        queueItemRepository.saveAll(waiting);
    }

    private QueueStateResponse buildQueueState(KaraokeGroup group, QueueMode queueType) {
        QueueItemResponse current = queueItemRepository.findCurrentPlaying(group.getId(), queueType)
                .map(QueueItemResponse::from)
                .orElse(null);
        List<QueueItemResponse> upcoming = queueItemRepository
                .findByGroupIdAndQueueTypeAndStatusOrdered(group.getId(), queueType, QueueItemStatus.WAITING)
                .stream()
                .map(QueueItemResponse::from)
                .toList();
        return new QueueStateResponse(group.getId(), queueType, group.getQueueVersion(), current, upcoming, upcoming.size());
    }

    private Map<String, Object> snapshotItem(QueueItem item) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", item.getId());
        map.put("queueType", item.getQueueType().name());
        map.put("videoId", item.getVideoId());
        map.put("title", item.getTitle());
        map.put("position", item.getPosition());
        map.put("status", item.getStatus().name());
        map.put("requestedBy", item.getRequestedBy().getDisplayName());
        return map;
    }

    private String describeReorderMovements(Map<Long, Integer> oldPositions, List<QueueItem> reordered) {
        List<String> moves = new ArrayList<>();
        QueueItem biggestMove = null;
        int maxDelta = 0;

        for (QueueItem item : reordered) {
            int oldPos = oldPositions.getOrDefault(item.getId(), item.getPosition());
            int newPos = item.getPosition();
            int delta = Math.abs(newPos - oldPos);
            if (delta > maxDelta) {
                maxDelta = delta;
                biggestMove = item;
            }
            if (oldPos != newPos) {
                moves.add("\"" + item.getTitle() + "\": " + oldPos + " → " + newPos);
            }
        }

        if (biggestMove == null) {
            return "Ordem mantida sem alterações.";
        }
        int oldPos = oldPositions.get(biggestMove.getId());
        String primary = "Moveu \"" + biggestMove.getTitle() + "\" da posição " + oldPos + " para a posição " + biggestMove.getPosition() + ".";
        if (moves.size() <= 2) {
            return primary;
        }
        return primary + " (" + String.join("; ", moves.subList(0, Math.min(4, moves.size()))) + ")";
    }
}
