package com.kanto.dto;

import com.kanto.domain.PasswordMatchStatus;
import com.kanto.domain.PasswordScoreEventType;
import com.kanto.domain.PasswordTurnStatus;
import com.kanto.domain.PasswordWordStatus;
import jakarta.validation.constraints.*;

import java.time.Instant;
import java.util.List;

public final class PasswordDtos {

    private PasswordDtos() {
    }

    public record CreatePasswordMatchRequest(
            @NotBlank(message = "Informe o nome da Dupla 1.")
            @Size(max = 80)
            String team1Name,

            @NotNull @Size(min = 2, max = 2, message = "A Dupla 1 deve ter exatamente 2 participantes.")
            List<Long> team1PlayerIds,

            @NotBlank(message = "Informe o nome da Dupla 2.")
            @Size(max = 80)
            String team2Name,

            @NotNull @Size(min = 2, max = 2, message = "A Dupla 2 deve ter exatamente 2 participantes.")
            List<Long> team2PlayerIds,

            @Min(value = 1, message = "Escolha pelo menos 1 carta por dupla.")
            @Max(value = 20, message = "Máximo de 20 cartas por dupla.")
            Integer cardsPerTeam,

            @Min(1) @Max(2)
            Integer startingTeamNumber
    ) {}

    public record PasswordPlayerView(
            Long userId,
            String displayName,
            int playerOrder
    ) {}

    public record PasswordTeamView(
            Long teamId,
            int teamNumber,
            String name,
            int score,
            int cardsCompleted,
            List<PasswordPlayerView> players
    ) {}

    /**
     * Visão pública de uma palavra da carta.
     * Enquanto a rodada estiver em andamento, palavras PENDING/SKIPPED têm wordText = null.
     */
    public record PasswordPublicWordView(
            Long wordId,
            int wordOrder,
            String wordText,
            PasswordWordStatus status,
            Long activeScoreEventId
    ) {}

    public record PasswordTurnPublicView(
            Long turnId,
            int turnNumber,
            Long teamId,
            int teamNumber,
            String teamName,
            Long clueGiverUserId,
            String clueGiverDisplayName,
            Long guesserUserId,
            String guesserDisplayName,
            boolean clueGiverReady,
            PasswordTurnStatus status,
            int correctCount,
            int skippedCount,
            int pendingCount,
            Instant startedAt,
            Instant completedAt,
            List<PasswordPublicWordView> words
    ) {}

    /**
     * Visão privada entregue APENAS ao integrante autorizado a dar as dicas na rodada ativa.
     */
    public record PasswordSecretWordView(
            Long wordId,
            int wordOrder,
            String wordText,
            PasswordWordStatus status,
            Long activeScoreEventId
    ) {}

    public record PasswordSecretCardResponse(
            Long matchId,
            Long turnId,
            int turnNumber,
            Long teamId,
            int teamNumber,
            String teamName,
            Long clueGiverUserId,
            String clueGiverDisplayName,
            Long guesserUserId,
            String guesserDisplayName,
            PasswordTurnStatus status,
            List<PasswordSecretWordView> words
    ) {}

    public record PasswordScoreEventView(
            Long eventId,
            Long turnId,
            int turnNumber,
            Long wordId,
            String wordText,
            Long teamId,
            int teamNumber,
            String teamName,
            PasswordScoreEventType eventType,
            int pointsDelta,
            Long actorUserId,
            String actorDisplayName,
            Long reversesEventId,
            boolean reversed,
            Long reversedByUserId,
            String reversedByDisplayName,
            Instant reversedAt,
            boolean canReverse,
            Instant createdAt
    ) {}

    public record PasswordMatchStatsView(
            int totalTurnsCompleted,
            int totalWordsCorrect,
            int totalWordsSkipped,
            int totalReversals
    ) {}

    public record PasswordPublicStateResponse(
            Long matchId,
            Long groupId,
            PasswordMatchStatus status,
            int cardsPerTeam,
            int startingTeamNumber,
            int activeTeamNumber,
            int currentTurnNumber,
            Long winnerTeamId,
            String winnerTeamName,
            boolean tie,
            Instant createdAt,
            Instant finishedAt,
            List<PasswordTeamView> teams,
            PasswordTurnPublicView currentTurn,
            List<PasswordScoreEventView> scoreEvents,
            PasswordMatchStatsView stats
    ) {}

    public record PasswordRealtimeEvent(
            String type,
            Long groupId,
            Long matchId,
            String actorDisplayName,
            String message,
            Instant timestamp,
            PasswordPublicStateResponse state
    ) {
        public static PasswordRealtimeEvent of(
                String type,
                Long groupId,
                Long matchId,
                String actorDisplayName,
                String message,
                PasswordPublicStateResponse state
        ) {
            return new PasswordRealtimeEvent(type, groupId, matchId, actorDisplayName, message, Instant.now(), state);
        }
    }
}
