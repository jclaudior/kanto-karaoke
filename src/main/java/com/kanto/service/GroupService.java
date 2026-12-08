package com.kanto.service;

import com.kanto.domain.*;
import com.kanto.dto.GroupDtos.*;
import com.kanto.dto.RealtimeEvent;
import com.kanto.exception.ApiException;
import com.kanto.repository.*;
import com.kanto.security.GroupAuthorizationService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.text.Normalizer;
import java.time.Instant;
import java.util.List;
import java.util.Map;

@Service
public class GroupService {

    private static final String INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final KaraokeGroupRepository groupRepository;
    private final GroupSettingsRepository settingsRepository;
    private final GroupMemberRepository memberRepository;
    private final QueueItemRepository queueItemRepository;
    private final UserRepository userRepository;
    private final GroupAuthorizationService authorizationService;
    private final AuditLogService auditLogService;
    private final RealtimeEventService realtimeEventService;
    private final String appBaseUrl;

    public GroupService(
            KaraokeGroupRepository groupRepository,
            GroupSettingsRepository settingsRepository,
            GroupMemberRepository memberRepository,
            QueueItemRepository queueItemRepository,
            UserRepository userRepository,
            GroupAuthorizationService authorizationService,
            AuditLogService auditLogService,
            RealtimeEventService realtimeEventService,
            @Value("${kanto.app.base-url:http://localhost:8080}") String appBaseUrl
    ) {
        this.groupRepository = groupRepository;
        this.settingsRepository = settingsRepository;
        this.memberRepository = memberRepository;
        this.queueItemRepository = queueItemRepository;
        this.userRepository = userRepository;
        this.authorizationService = authorizationService;
        this.auditLogService = auditLogService;
        this.realtimeEventService = realtimeEventService;
        this.appBaseUrl = appBaseUrl.endsWith("/") ? appBaseUrl.substring(0, appBaseUrl.length() - 1) : appBaseUrl;
    }

    @Transactional
    public GroupDetailResponse createGroup(Long userId, CreateGroupRequest request) {
        User creator = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.unauthorized("Usuário não encontrado."));

        KaraokeGroup group = new KaraokeGroup();
        group.setName(request.name().trim());
        group.setSlug(generateUniqueSlug(request.name()));
        group.setInviteCode(generateUniqueInviteCode());
        group.setAdminUser(creator);
        group.setQueueVersion(0L);
        group.setActive(true);
        group = groupRepository.save(group);

        GroupSettings settings = new GroupSettings();
        settings.setGroup(group);
        settings.setMaxPendingSongsPerUser(0);
        settings.setAllowDuplicateSongs(false);
        settings.setAllowParticipantReorder(true);
        settings.setSongTransitionSeconds(10);
        settings.setActiveMode(QueueMode.KARAOKE);
        settings.setAutoPlayPlaylistWhenKaraokeEmpty(true);
        settings = settingsRepository.save(settings);

        GroupMember adminMember = new GroupMember();
        adminMember.setGroup(group);
        adminMember.setUser(creator);
        adminMember.setRole(GroupRole.ADMIN);
        adminMember.setActive(true);
        memberRepository.save(adminMember);

        return GroupDetailResponse.of(group, GroupRole.ADMIN, 1L, 0L, settings, buildShareUrl(group));
    }

    @Transactional
    public GroupDetailResponse joinByInviteCode(Long userId, JoinGroupRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.unauthorized("Usuário não encontrado."));

        String code = request.inviteCode().trim().toUpperCase();
        KaraokeGroup group = groupRepository.findByInviteCodeIgnoreCaseAndActiveTrue(code)
                .orElseThrow(() -> ApiException.notFound("Nenhum grupo encontrado com este código de convite."));

        GroupMember member = memberRepository.findByGroupIdAndUserId(group.getId(), userId)
                .map(existing -> {
                    if (!existing.isActive()) {
                        existing.setActive(true);
                        existing.setRemovedAt(null);
                        existing.setRole(GroupRole.PARTICIPANT);
                    }
                    existing.setLastAccessedAt(Instant.now());
                    return memberRepository.save(existing);
                })
                .orElseGet(() -> {
                    GroupMember created = new GroupMember();
                    created.setGroup(group);
                    created.setUser(user);
                    created.setRole(GroupRole.PARTICIPANT);
                    created.setActive(true);
                    return memberRepository.save(created);
                });

        GroupSettings settings = settingsRepository.findByGroupId(group.getId())
                .orElseThrow(() -> ApiException.notFound("Configurações do grupo não encontradas."));
        long memberCount = memberRepository.countByGroupIdAndActiveTrue(group.getId());
        long pendingCount = queueItemRepository.countByGroupIdAndStatus(group.getId(), QueueItemStatus.WAITING);

        realtimeEventService.publishAfterCommit(
                group.getId(),
                RealtimeEvent.of(
                        "MEMBER_JOINED",
                        group.getId(),
                        group.getQueueVersion(),
                        user.getDisplayName(),
                        user.getDisplayName() + " entrou no grupo.",
                        GroupMemberResponse.from(member)
                )
        );

        return GroupDetailResponse.of(group, member.getRole(), memberCount, pendingCount, settings, buildShareUrl(group));
    }

    @Transactional(readOnly = true)
    public List<GroupSummaryResponse> listMyGroups(Long userId) {
        return memberRepository.findActiveMembershipsByUserId(userId).stream()
                .map(gm -> {
                    KaraokeGroup g = gm.getGroup();
                    long members = memberRepository.countByGroupIdAndActiveTrue(g.getId());
                    long pending = queueItemRepository.countByGroupIdAndStatus(g.getId(), QueueItemStatus.WAITING);
                    String currentTitle = queueItemRepository.findCurrentPlaying(g.getId(), QueueMode.KARAOKE)
                            .or(() -> queueItemRepository.findCurrentPlaying(g.getId(), QueueMode.PLAYLIST))
                            .map(QueueItem::getTitle)
                            .orElse(null);
                    return new GroupSummaryResponse(
                            g.getId(),
                            g.getName(),
                            g.getSlug(),
                            g.getInviteCode(),
                            gm.getRole(),
                            members,
                            pending,
                            currentTitle,
                            gm.getLastAccessedAt(),
                            g.getCreatedAt()
                    );
                })
                .toList();
    }

    @Transactional
    public GroupDetailResponse getGroupDetail(Long groupId, Long userId) {
        GroupMember membership = authorizationService.requireMembership(groupId, userId);
        membership.setLastAccessedAt(Instant.now());
        memberRepository.save(membership);

        KaraokeGroup group = membership.getGroup();
        GroupSettings settings = settingsRepository.findByGroupId(groupId)
                .orElseThrow(() -> ApiException.notFound("Configurações do grupo não encontradas."));
        long members = memberRepository.countByGroupIdAndActiveTrue(groupId);
        long pending = queueItemRepository.countByGroupIdAndStatus(groupId, QueueItemStatus.WAITING);

        return GroupDetailResponse.of(group, membership.getRole(), members, pending, settings, buildShareUrl(group));
    }

    @Transactional(readOnly = true)
    public List<GroupMemberResponse> listMembers(Long groupId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        return memberRepository.findActiveMembersByGroupId(groupId).stream()
                .map(GroupMemberResponse::from)
                .toList();
    }

    @Transactional
    public GroupDetailResponse updateGroup(Long groupId, Long userId, UpdateGroupRequest request) {
        GroupMember admin = authorizationService.requireAdmin(groupId, userId);
        KaraokeGroup group = admin.getGroup();
        String oldName = group.getName();
        String newName = request.name().trim();
        group.setName(newName);
        groupRepository.save(group);

        auditLogService.record(
                group,
                admin.getUser(),
                AuditAction.SETTINGS_UPDATED,
                admin.getUser().getDisplayName() + " alterou o nome do grupo.",
                "Nome alterado de \"" + oldName + "\" para \"" + newName + "\".",
                Map.of("name", oldName),
                Map.of("name", newName)
        );

        GroupSettings settings = settingsRepository.findByGroupId(groupId)
                .orElseThrow(() -> ApiException.notFound("Configurações do grupo não encontradas."));
        long members = memberRepository.countByGroupIdAndActiveTrue(groupId);
        long pending = queueItemRepository.countByGroupIdAndStatus(groupId, QueueItemStatus.WAITING);
        return GroupDetailResponse.of(group, GroupRole.ADMIN, members, pending, settings, buildShareUrl(group));
    }

    @Transactional
    public GroupSettingsResponse updateSettings(Long groupId, Long userId, UpdateSettingsRequest request) {
        GroupMember admin = authorizationService.requireAdmin(groupId, userId);
        KaraokeGroup group = admin.getGroup();
        GroupSettings settings = settingsRepository.findByGroupId(groupId)
                .orElseThrow(() -> ApiException.notFound("Configurações do grupo não encontradas."));

        Map<String, Object> before = Map.of(
                "maxPendingSongsPerUser", settings.getMaxPendingSongsPerUser(),
                "allowDuplicateSongs", settings.isAllowDuplicateSongs(),
                "allowParticipantReorder", settings.isAllowParticipantReorder(),
                "songTransitionSeconds", settings.getSongTransitionSeconds(),
                "activeMode", settings.getActiveMode().name(),
                "autoPlayPlaylistWhenKaraokeEmpty", settings.isAutoPlayPlaylistWhenKaraokeEmpty()
        );

        settings.setMaxPendingSongsPerUser(request.maxPendingSongsPerUser());
        settings.setAllowDuplicateSongs(request.allowDuplicateSongs());
        settings.setAllowParticipantReorder(request.allowParticipantReorder());
        if (request.songTransitionSeconds() != null) {
            settings.setSongTransitionSeconds(request.songTransitionSeconds());
        }
        if (request.activeMode() != null) {
            settings.setActiveMode(request.activeMode());
        }
        if (request.autoPlayPlaylistWhenKaraokeEmpty() != null) {
            settings.setAutoPlayPlaylistWhenKaraokeEmpty(request.autoPlayPlaylistWhenKaraokeEmpty());
        }
        settings = settingsRepository.save(settings);

        Map<String, Object> after = Map.of(
                "maxPendingSongsPerUser", settings.getMaxPendingSongsPerUser(),
                "allowDuplicateSongs", settings.isAllowDuplicateSongs(),
                "allowParticipantReorder", settings.isAllowParticipantReorder(),
                "songTransitionSeconds", settings.getSongTransitionSeconds(),
                "activeMode", settings.getActiveMode().name(),
                "autoPlayPlaylistWhenKaraokeEmpty", settings.isAutoPlayPlaylistWhenKaraokeEmpty()
        );

        String details = String.format(
                "Modo: %s | Limite: %s | Preparo: %s | Som ambiente automático: %s",
                settings.getActiveMode() == QueueMode.KARAOKE ? "Karaokê" : "Playlist",
                settings.getMaxPendingSongsPerUser() == 0
                        ? "Ilimitado"
                        : settings.getMaxPendingSongsPerUser() + " músicas/pessoa",
                settings.getSongTransitionSeconds() == 0
                        ? "Imediato"
                        : settings.getSongTransitionSeconds() + "s",
                settings.isAutoPlayPlaylistWhenKaraokeEmpty() ? "Ativo" : "Desativado"
        );

        auditLogService.record(
                group,
                admin.getUser(),
                AuditAction.SETTINGS_UPDATED,
                admin.getUser().getDisplayName() + " atualizou as configurações do grupo.",
                details,
                before,
                after
        );

        GroupSettingsResponse response = GroupSettingsResponse.from(settings);
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "QUEUE_UPDATED",
                        groupId,
                        group.getQueueVersion(),
                        admin.getUser().getDisplayName(),
                        "Configurações do grupo atualizadas.",
                        response
                )
        );
        return response;
    }

    @Transactional
    public GroupSettingsResponse switchActiveMode(Long groupId, Long userId, QueueMode mode) {
        GroupMember admin = authorizationService.requireAdmin(groupId, userId);
        KaraokeGroup group = admin.getGroup();
        GroupSettings settings = settingsRepository.findByGroupId(groupId)
                .orElseThrow(() -> ApiException.notFound("Configurações do grupo não encontradas."));

        QueueMode previous = settings.getActiveMode();
        if (previous == mode) {
            return GroupSettingsResponse.from(settings);
        }

        settings.setActiveMode(mode);
        settings = settingsRepository.save(settings);

        String label = mode == QueueMode.KARAOKE ? "Modo Karaokê" : "Modo Playlist";
        auditLogService.record(
                group,
                admin.getUser(),
                AuditAction.MODE_CHANGED,
                admin.getUser().getDisplayName() + " alternou a TV para " + label + ".",
                "Alterado de " + previous + " para " + mode + ".",
                Map.of("activeMode", previous.name()),
                Map.of("activeMode", mode.name())
        );

        GroupSettingsResponse response = GroupSettingsResponse.from(settings);
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "MODE_CHANGED",
                        groupId,
                        group.getQueueVersion(),
                        admin.getUser().getDisplayName(),
                        admin.getUser().getDisplayName() + " alternou a TV para " + label + ".",
                        response
                )
        );
        return response;
    }

    @Transactional
    public GroupMemberResponse updateMemberRole(Long groupId, Long actorUserId, Long targetUserId, UpdateMemberRoleRequest request) {
        GroupMember admin = authorizationService.requireAdmin(groupId, actorUserId);
        GroupMember target = memberRepository.findActiveMembership(groupId, targetUserId)
                .orElseThrow(() -> ApiException.notFound("Participante não encontrado neste grupo."));

        if (target.getRole() == GroupRole.ADMIN && request.role() == GroupRole.PARTICIPANT) {
            long adminCount = memberRepository.countByGroupIdAndRoleAndActiveTrue(groupId, GroupRole.ADMIN);
            if (adminCount <= 1) {
                throw ApiException.badRequest("LAST_ADMIN", "O grupo precisa manter pelo menos um administrador.");
            }
        }

        GroupRole previousRole = target.getRole();
        target.setRole(request.role());
        target = memberRepository.save(target);

        auditLogService.record(
                admin.getGroup(),
                admin.getUser(),
                AuditAction.MEMBER_ROLE_CHANGED,
                admin.getUser().getDisplayName() + " alterou a permissão de " + target.getUser().getDisplayName() + ".",
                "Papel alterado de " + previousRole + " para " + request.role() + ".",
                Map.of("userId", targetUserId, "role", previousRole.name()),
                Map.of("userId", targetUserId, "role", request.role().name())
        );

        return GroupMemberResponse.from(target);
    }

    @Transactional
    public void removeMember(Long groupId, Long actorUserId, Long targetUserId) {
        GroupMember admin = authorizationService.requireAdmin(groupId, actorUserId);
        GroupMember target = memberRepository.findActiveMembership(groupId, targetUserId)
                .orElseThrow(() -> ApiException.notFound("Participante não encontrado neste grupo."));

        if (target.getRole() == GroupRole.ADMIN) {
            long adminCount = memberRepository.countByGroupIdAndRoleAndActiveTrue(groupId, GroupRole.ADMIN);
            if (adminCount <= 1) {
                throw ApiException.badRequest("LAST_ADMIN", "Não é possível remover o único administrador do grupo.");
            }
        }

        target.setActive(false);
        target.setRemovedAt(Instant.now());
        memberRepository.save(target);

        KaraokeGroup group = admin.getGroup();
        auditLogService.record(
                group,
                admin.getUser(),
                AuditAction.MEMBER_REMOVED,
                admin.getUser().getDisplayName() + " removeu " + target.getUser().getDisplayName() + " do grupo.",
                null,
                Map.of("userId", targetUserId, "displayName", target.getUser().getDisplayName(), "active", true),
                Map.of("userId", targetUserId, "displayName", target.getUser().getDisplayName(), "active", false)
        );

        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "MEMBER_LEFT",
                        groupId,
                        group.getQueueVersion(),
                        admin.getUser().getDisplayName(),
                        target.getUser().getDisplayName() + " foi removido do grupo.",
                        Map.of("userId", targetUserId)
                )
        );
    }

    private String buildShareUrl(KaraokeGroup group) {
        return appBaseUrl + "/?invite=" + group.getInviteCode();
    }

    private String generateUniqueSlug(String name) {
        String normalized = Normalizer.normalize(name.trim().toLowerCase(), Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("(^-|-$)", "");
        if (normalized.isBlank()) {
            normalized = "grupo-kanto";
        }
        String candidate = normalized;
        int suffix = 1;
        while (groupRepository.existsBySlug(candidate)) {
            candidate = normalized + "-" + (++suffix);
        }
        return candidate;
    }

    private String generateUniqueInviteCode() {
        for (int attempt = 0; attempt < 20; attempt++) {
            StringBuilder sb = new StringBuilder(6);
            for (int i = 0; i < 6; i++) {
                sb.append(INVITE_ALPHABET.charAt(RANDOM.nextInt(INVITE_ALPHABET.length())));
            }
            String code = sb.toString();
            if (!groupRepository.existsByInviteCode(code)) {
                return code;
            }
        }
        throw new IllegalStateException("Não foi possível gerar código de convite único.");
    }
}
