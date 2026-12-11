package com.kanto.service;

import com.kanto.domain.GroupMember;
import com.kanto.dto.RealtimeEvent;
import com.kanto.security.GroupAuthorizationService;
import org.springframework.stereotype.Service;

import java.util.concurrent.ConcurrentHashMap;

/**
 * Estado em tempo real de controles da TV por grupo (pausa da música e exibição dos jogos na TV).
 * Não requer alterações no banco de dados e sincroniza instantaneamente via WebSocket.
 */
@Service
public class TvControlService {

    public record TvControlState(boolean paused, boolean showGamesOnTv, boolean gameSoundEnabled) {}

    private final GroupAuthorizationService authorizationService;
    private final RealtimeEventService realtimeEventService;
    private final ConcurrentHashMap<Long, TvControlState> states = new ConcurrentHashMap<>();

    public TvControlService(
            GroupAuthorizationService authorizationService,
            RealtimeEventService realtimeEventService
    ) {
        this.authorizationService = authorizationService;
        this.realtimeEventService = realtimeEventService;
    }

    public TvControlState getState(Long groupId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        return states.getOrDefault(groupId, new TvControlState(false, true, true));
    }

    public TvControlState setPaused(Long groupId, Long userId, boolean paused) {
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        TvControlState updated = states.compute(groupId, (id, current) -> {
            boolean showGames = current != null ? current.showGamesOnTv() : true;
            boolean gameSound = current != null ? current.gameSoundEnabled() : true;
            return new TvControlState(paused, showGames, gameSound);
        });

        String actor = member.getUser().getDisplayName();
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "TV_CONTROL_UPDATED",
                        groupId,
                        0L,
                        actor,
                        paused ? actor + " pausou a música na TV." : actor + " retomou a música na TV.",
                        updated
                )
        );
        return updated;
    }

    public TvControlState setShowGamesOnTv(Long groupId, Long userId, boolean showGamesOnTv) {
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        TvControlState updated = states.compute(groupId, (id, current) -> {
            boolean paused = current != null && current.paused();
            boolean gameSound = current != null ? current.gameSoundEnabled() : true;
            return new TvControlState(paused, showGamesOnTv, gameSound);
        });

        String actor = member.getUser().getDisplayName();
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "TV_CONTROL_UPDATED",
                        groupId,
                        0L,
                        actor,
                        showGamesOnTv
                                ? actor + " ativou a exibição dos jogos na TV."
                                : actor + " ocultou os jogos na TV (mantendo apenas a música).",
                        updated
                )
        );
        return updated;
    }

    public TvControlState setGameSoundEnabled(Long groupId, Long userId, boolean gameSoundEnabled) {
        GroupMember member = authorizationService.requireMembership(groupId, userId);
        TvControlState updated = states.compute(groupId, (id, current) -> {
            boolean paused = current != null && current.paused();
            boolean showGames = current != null ? current.showGamesOnTv() : true;
            return new TvControlState(paused, showGames, gameSoundEnabled);
        });

        String actor = member.getUser().getDisplayName();
        realtimeEventService.publishAfterCommit(
                groupId,
                RealtimeEvent.of(
                        "TV_CONTROL_UPDATED",
                        groupId,
                        0L,
                        actor,
                        gameSoundEnabled
                                ? actor + " ativou os sons dos jogos na TV."
                                : actor + " desligou os sons dos jogos na TV.",
                        updated
                )
        );
        return updated;
    }
}
