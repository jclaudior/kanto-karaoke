package com.kanto.service;

import com.kanto.domain.PasswordMatchStatus;
import com.kanto.exception.ApiException;
import com.kanto.impostor.domain.ImpostorEnums.ImpostorGameStatus;
import com.kanto.impostor.repository.ImpostorGameRepository;
import com.kanto.repository.PasswordMatchRepository;
import com.kanto.security.GroupAuthorizationService;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Coordena exclusividade de sala entre todos os jogos da Sala de Games (Gartic, Password, Impostor)
 * dentro de um grupo, evitando que dois jogos fiquem abertos ao mesmo tempo.
 */
@Service
public class ActiveGameService {

    private static final List<ImpostorGameStatus> ACTIVE_IMPOSTOR_STATUSES = List.of(
            ImpostorGameStatus.LOBBY,
            ImpostorGameStatus.DISTRIBUINDO_PAPEIS,
            ImpostorGameStatus.EM_ANDAMENTO,
            ImpostorGameStatus.ELIMINACAO,
            ImpostorGameStatus.REUNIAO,
            ImpostorGameStatus.VOTACAO,
            ImpostorGameStatus.RESULTADO_VOTACAO
    );

    private final GarticGameService garticGameService;
    private final PasswordGameService passwordGameService;
    private final PasswordMatchRepository passwordMatchRepository;
    private final ImpostorGameRepository impostorGameRepository;
    private final GroupAuthorizationService authorizationService;

    public ActiveGameService(
            @Lazy GarticGameService garticGameService,
            @Lazy PasswordGameService passwordGameService,
            PasswordMatchRepository passwordMatchRepository,
            ImpostorGameRepository impostorGameRepository,
            GroupAuthorizationService authorizationService
    ) {
        this.garticGameService = garticGameService;
        this.passwordGameService = passwordGameService;
        this.passwordMatchRepository = passwordMatchRepository;
        this.impostorGameRepository = impostorGameRepository;
        this.authorizationService = authorizationService;
    }

    public record ActiveGameStatus(
            boolean hasActiveGame,
            String activeGame,
            String activeGameLabel,
            String message
    ) {}

    public ActiveGameStatus getActiveGameStatus(Long groupId, Long userId) {
        authorizationService.requireMembership(groupId, userId);
        return inspectActiveGame(groupId);
    }

    public ActiveGameStatus inspectActiveGame(Long groupId) {
        if (garticGameService.hasActiveSession(groupId)) {
            return new ActiveGameStatus(
                    true,
                    "GARTIC",
                    "Gartic",
                    "Há uma sala de Gartic aberta neste grupo."
            );
        }
        if (passwordGameService.hasOpenLobby(groupId)
                || passwordMatchRepository.findFirstByGroupIdAndStatusOrderByCreatedAtDesc(groupId, PasswordMatchStatus.IN_PROGRESS).isPresent()) {
            return new ActiveGameStatus(
                    true,
                    "PASSWORD",
                    "Password",
                    "Há uma sala de Password aberta neste grupo."
            );
        }
        if (impostorGameRepository.findFirstByGroupIdAndStatusInOrderByCreatedAtDesc(groupId, ACTIVE_IMPOSTOR_STATUSES).isPresent()) {
            return new ActiveGameStatus(
                    true,
                    "IMPOSTOR",
                    "Impostor",
                    "Há uma sala de Impostor aberta neste grupo."
            );
        }
        return new ActiveGameStatus(false, null, null, null);
    }

    public void assertNoOtherActiveGame(Long groupId, String startingGame) {
        ActiveGameStatus status = inspectActiveGame(groupId);
        if (status.hasActiveGame() && !startingGame.equals(status.activeGame())) {
            throw ApiException.conflict(
                    "ANOTHER_GAME_ACTIVE",
                    "Já existe uma sala de " + status.activeGameLabel()
                            + " aberta neste grupo. Encerre-a antes de abrir outro jogo.",
                    null
            );
        }
    }
}
