package com.kanto.service;

import com.kanto.domain.*;
import com.kanto.dto.GameRoomDtos.*;
import com.kanto.exception.ApiException;
import com.kanto.repository.GroupGameRoomRepository;
import com.kanto.repository.KaraokeGroupRepository;
import com.kanto.security.GroupAuthorizationService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Serviço isolado da Sala de Games.
 * Nunca interage com filas musicais, reprodução ou eventos do player.
 */
@Service
public class GameRoomService {

    private final GroupGameRoomRepository gameRoomRepository;
    private final KaraokeGroupRepository groupRepository;
    private final GroupAuthorizationService authorizationService;
    private final GameRoomUrlValidator urlValidator;
    private final AuditLogService auditLogService;
    private final RealtimeEventService realtimeEventService;

    public GameRoomService(
            GroupGameRoomRepository gameRoomRepository,
            KaraokeGroupRepository groupRepository,
            GroupAuthorizationService authorizationService,
            GameRoomUrlValidator urlValidator,
            AuditLogService auditLogService,
            RealtimeEventService realtimeEventService
    ) {
        this.gameRoomRepository = gameRoomRepository;
        this.groupRepository = groupRepository;
        this.authorizationService = authorizationService;
        this.urlValidator = urlValidator;
        this.auditLogService = auditLogService;
        this.realtimeEventService = realtimeEventService;
    }

    @Transactional(readOnly = true)
    public List<GameRoomResponse> listRooms(Long groupId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        return gameRoomRepository.findByGroupIdOrderByUpdatedAtDesc(groupId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public GameRoomResponse upsertRoom(Long groupId, Long userId, GameProvider provider, UpsertGameRoomRequest request) {
        GroupMember admin = authorizationService.requireAdmin(groupId, userId);
        KaraokeGroup group = groupRepository.findById(groupId)
                .orElseThrow(() -> ApiException.notFound("Grupo não encontrado."));

        String normalizedUrl = urlValidator.validateAndNormalizeUrl(provider, request.roomUrl());
        String cleanName = (request.roomName() == null || request.roomName().isBlank())
                ? "Sala Gartic — " + group.getName()
                : request.roomName().trim();
        if (cleanName.length() > 120) {
            cleanName = cleanName.substring(0, 120);
        }

        String cleanCode = (request.roomCode() == null || request.roomCode().isBlank())
                ? urlValidator.extractRoomCodeIfPossible(provider, normalizedUrl)
                : request.roomCode().trim();
        if (cleanCode != null && cleanCode.length() > 64) {
            cleanCode = cleanCode.substring(0, 64);
        }

        GroupGameRoom existing = gameRoomRepository.findByGroupIdAndGameProvider(groupId, provider).orElse(null);
        boolean isUpdate = existing != null;
        Map<String, Object> before = isUpdate ? snapshot(existing) : null;

        GroupGameRoom room = isUpdate ? existing : new GroupGameRoom();
        room.setGroup(group);
        room.setGameProvider(provider);
        room.setRoomName(cleanName);
        room.setRoomUrl(normalizedUrl);
        room.setRoomCode(cleanCode);
        room.setCreatedBy(admin.getUser());
        room.setActive(true);

        GroupGameRoom saved = gameRoomRepository.save(room);
        GameRoomResponse response = toResponse(saved);

        AuditAction auditAction = isUpdate ? AuditAction.GAME_ROOM_UPDATED : AuditAction.GAME_ROOM_CONFIGURED;
        String summary = isUpdate
                ? admin.getUser().getDisplayName() + " atualizou a sala de Gartic \"" + saved.getRoomName() + "\"."
                : admin.getUser().getDisplayName() + " configurou a sala de Gartic \"" + saved.getRoomName() + "\".";
        String details = "Link: " + saved.getRoomUrl()
                + (saved.getRoomCode() != null ? " • Código: " + saved.getRoomCode() : "");

        auditLogService.record(
                group,
                admin.getUser(),
                auditAction,
                summary,
                details,
                before,
                snapshot(saved)
        );

        realtimeEventService.publishGameEventAfterCommit(
                groupId,
                GameRoomRealtimeEvent.of(
                        isUpdate ? "GAME_ROOM_UPDATED" : "GAME_ROOM_CONFIGURED",
                        groupId,
                        provider,
                        admin.getUser().getDisplayName(),
                        summary,
                        response
                )
        );

        return response;
    }

    @Transactional
    public GameRoomResponse closeRoom(Long groupId, Long userId, GameProvider provider) {
        GroupMember admin = authorizationService.requireAdmin(groupId, userId);
        KaraokeGroup group = groupRepository.findById(groupId)
                .orElseThrow(() -> ApiException.notFound("Grupo não encontrado."));

        GroupGameRoom room = gameRoomRepository.findByGroupIdAndGameProvider(groupId, provider)
                .orElseThrow(() -> ApiException.notFound("Nenhuma sala de jogo configurada para este grupo."));

        Map<String, Object> before = snapshot(room);
        room.setActive(false);
        GroupGameRoom saved = gameRoomRepository.save(room);
        GameRoomResponse response = toResponse(saved);

        String summary = admin.getUser().getDisplayName() + " encerrou a sala de Gartic \"" + saved.getRoomName() + "\".";
        auditLogService.record(
                group,
                admin.getUser(),
                AuditAction.GAME_ROOM_CLOSED,
                summary,
                "A música e a playlist do grupo permanecem inalteradas.",
                before,
                snapshot(saved)
        );

        realtimeEventService.publishGameEventAfterCommit(
                groupId,
                GameRoomRealtimeEvent.of(
                        "GAME_ROOM_CLOSED",
                        groupId,
                        provider,
                        admin.getUser().getDisplayName(),
                        summary,
                        response
                )
        );

        return response;
    }

    @Transactional
    public void removeRoom(Long groupId, Long userId, GameProvider provider) {
        GroupMember admin = authorizationService.requireAdmin(groupId, userId);
        KaraokeGroup group = groupRepository.findById(groupId)
                .orElseThrow(() -> ApiException.notFound("Grupo não encontrado."));

        GroupGameRoom room = gameRoomRepository.findByGroupIdAndGameProvider(groupId, provider)
                .orElseThrow(() -> ApiException.notFound("Nenhuma sala de jogo configurada para este grupo."));

        Map<String, Object> before = snapshot(room);
        String roomName = room.getRoomName();
        gameRoomRepository.delete(room);

        String summary = admin.getUser().getDisplayName() + " removeu a configuração da sala de Gartic \"" + roomName + "\".";
        auditLogService.record(
                group,
                admin.getUser(),
                AuditAction.GAME_ROOM_REMOVED,
                summary,
                "Configuração removida da Sala de Games.",
                before,
                null
        );

        realtimeEventService.publishGameEventAfterCommit(
                groupId,
                GameRoomRealtimeEvent.of(
                        "GAME_ROOM_REMOVED",
                        groupId,
                        provider,
                        admin.getUser().getDisplayName(),
                        summary,
                        null
                )
        );
    }

    private GameRoomResponse toResponse(GroupGameRoom room) {
        return new GameRoomResponse(
                room.getId(),
                room.getGroup().getId(),
                room.getGameProvider(),
                room.getRoomName(),
                room.getRoomUrl(),
                room.getRoomCode(),
                room.isActive(),
                room.getCreatedBy().getId(),
                room.getCreatedBy().getDisplayName(),
                room.getCreatedAt(),
                room.getUpdatedAt()
        );
    }

    private Map<String, Object> snapshot(GroupGameRoom room) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", room.getId());
        map.put("gameProvider", room.getGameProvider().name());
        map.put("roomName", room.getRoomName());
        map.put("roomUrl", room.getRoomUrl());
        map.put("roomCode", room.getRoomCode());
        map.put("active", room.isActive());
        return map;
    }
}
