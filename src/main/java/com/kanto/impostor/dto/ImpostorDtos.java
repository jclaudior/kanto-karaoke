package com.kanto.impostor.dto;

import com.kanto.impostor.domain.ImpostorEnums.*;
import jakarta.validation.constraints.*;

import java.time.Instant;
import java.util.List;

public final class ImpostorDtos {

    private ImpostorDtos() {}

    // ===== Equipments & Print Jobs =====

    public record CreateEquipmentRequest(
            @NotBlank(message = "Informe o nome do equipamento.")
            @Size(max = 100)
            String name,
            @Size(max = 300)
            String description
    ) {}

    public record UpdateEquipmentRequest(
            @NotBlank @Size(max = 100) String name,
            @Size(max = 300) String description,
            Boolean active
    ) {}

    public record EquipmentResponse(
            Long id,
            Long groupId,
            String code,
            String name,
            String description,
            boolean active,
            String qrPath,
            Instant createdAt
    ) {}

    public record RecordPrintJobRequest(
            @NotNull Long equipmentId,
            @Size(max = 60) String printerModel,
            @NotNull ImpostorPrintStatus status,
            @Size(max = 500) String errorMessage
    ) {}

    public record UpdatePrintJobStatusRequest(
            @NotNull ImpostorPrintStatus status,
            @Size(max = 500) String errorMessage
    ) {}

    public record PrintJobResponse(
            Long id,
            Long equipmentId,
            String equipmentCode,
            String equipmentName,
            Long userId,
            String userDisplayName,
            String printerModel,
            ImpostorPrintStatus status,
            String errorMessage,
            Instant createdAt,
            Instant updatedAt
    ) {}

    // ===== Game Configuration & Actions =====

    public record CreateImpostorGameRequest(
            @NotBlank(message = "Informe o nome da partida.")
            @Size(max = 120)
            String name,
            @Min(1) @Max(5) Integer impostorCount,
            @Min(0) @Max(5) Integer maxInfectedWords,
            @Min(15) @Max(600) Integer discussionSeconds,
            @Min(15) @Max(300) Integer votingSeconds,
            @Min(3) @Max(60) Integer eliminationAnnounceSeconds,
            @Min(5) @Max(600) Integer sabotageMinDelaySeconds,
            @Min(5) @Max(900) Integer sabotageMaxDelaySeconds,
            Boolean allowSelfVote,
            ImpostorTieRule tieBreakerRule,
            List<Long> equipmentIds
    ) {}

    public record InfectWordRequest(
            @NotNull(message = "Selecione o jogador cuja palavra será infectada.")
            Long targetUserId
    ) {}

    public record ScheduleSabotageRequest(
            @NotBlank(message = "Informe sua palavra secreta para confirmar a sabotagem.")
            @Size(max = 80)
            String secretWord
    ) {}

    public record SubmitRepairRequest(
            @NotNull(message = "Selecione uma palavra para tentar o reparo.")
            Long wordId,
            @NotBlank(message = "Identificador da operação obrigatório.")
            @Size(max = 64)
            String operationId
    ) {}

    public record CastVoteRequest(
            Long targetUserId // null = skip vote
    ) {}

    public record AddTestPlayersRequest(
            @Min(1) @Max(10) Integer count,
            @Size(max = 80) String displayName
    ) {}

    public record StartImpostorGameRequest(
            Long forceImpostorUserId
    ) {}

    // ===== Public Views (ZERO secret words or unrevealed roles!) =====

    public record ImpostorPublicPlayerView(
            Long userId,
            String displayName,
            boolean alive,
            ImpostorEliminationCause eliminationCause,
            ImpostorRole revealedRole // ONLY populated if ejected by vote OR game FINALIZADA!
    ) {}

    public record ImpostorPublicEquipmentView(
            Long gameEquipmentId,
            Long equipmentId,
            String code,
            String name,
            String description,
            ImpostorEquipmentStatus status, // SABOTAGEM_PROGRAMADA is masked as OPERACIONAL publicly!
            Instant sabotagedAt,
            Long repairingByUserId,
            String repairingByDisplayName,
            Instant repairStartedAt
    ) {}

    public record ImpostorPublicEliminationView(
            Long id,
            Long eliminatedUserId,
            String eliminatedDisplayName,
            String equipmentName,
            String usedWordText, // NEVER includes word owner!
            int wordRound,
            Instant createdAt
    ) {}

    public record ImpostorPublicMeetingView(
            Long id,
            int meetingNumber,
            ImpostorMeetingStatus status,
            Instant discussionEndsAt,
            Instant votingEndsAt,
            int votesCastCount,
            int eligibleVotersCount,
            Long ejectedUserId,
            String ejectedDisplayName,
            ImpostorRole ejectedRole,
            boolean wasTie
    ) {}

    public record ImpostorPublicEventView(
            Long id,
            String eventType,
            String summary,
            Instant createdAt
    ) {}

    public record ImpostorPublicGameState(
            Long gameId,
            Long groupId,
            String name,
            ImpostorGameStatus status,
            int impostorCount,
            int maxInfectedWords,
            int discussionSeconds,
            int votingSeconds,
            int eliminationAnnounceSeconds,
            int sabotageMinDelaySeconds,
            int sabotageMaxDelaySeconds,
            boolean allowSelfVote,
            ImpostorTieRule tieBreakerRule,
            int wordRound,
            Instant phaseEndsAt,
            Instant emergencyMeetingAvailableAt,
            ImpostorWinnerTeam winnerTeam,
            String winnerReason,
            Long createdByUserId,
            Instant startedAt,
            Instant finishedAt,
            List<ImpostorPublicPlayerView> players,
            List<ImpostorPublicEquipmentView> equipments,
            ImpostorPublicEliminationView latestElimination,
            List<ImpostorPublicEliminationView> eliminations,
            ImpostorPublicMeetingView currentMeeting,
            List<ImpostorPublicEventView> recentEvents
    ) {}

    // ===== Private Personal View (ONLY for the authenticated player!) =====

    public record ImpostorFellowView(
            Long userId,
            String displayName,
            boolean alive
    ) {}

    public record ImpostorMySecretView(
            Long gameId,
            boolean participating,
            boolean alive,
            ImpostorRole role,
            String secretWord,
            int wordRound,
            boolean canInfectNow,
            int infectedCountThisRound,
            int maxInfectedWords,
            boolean hasPendingSabotage,
            boolean hasVotedInCurrentMeeting,
            List<ImpostorFellowView> fellowImpostors // ONLY populated if role == IMPOSTOR
    ) {}

    // ===== Equipment Scan & Repair Views =====

    public record ImpostorRepairOptionView(
            Long wordId,
            String ownerDisplayName,
            String wordText
            // NEVER exposes wordType, role, or infected flag!
    ) {}

    public record EquipmentScanResponse(
            Long groupId,
            String groupName,
            EquipmentResponse equipment,
            Long activeGameId,
            String activeGameName,
            ImpostorGameStatus gameStatus,
            boolean participating,
            boolean alive,
            ImpostorEquipmentStatus visibleEquipmentStatus,
            boolean canRepair,
            boolean canSabotage,
            String message,
            List<ImpostorRepairOptionView> repairOptions
    ) {}

    public record RepairResultResponse(
            String outcome, // REPAIRED | ELIMINATED_IMPOSTOR_WORD | ELIMINATED_INFECTED_WORD
            String message,
            String usedWordText,
            ImpostorPublicGameState gameState
    ) {}

    // ===== Realtime Public Broadcast =====

    public record ImpostorRealtimeEvent(
            String type,
            Long groupId,
            Long gameId,
            String message,
            Instant timestamp,
            ImpostorPublicGameState state
    ) {
        public static ImpostorRealtimeEvent of(String type, Long groupId, Long gameId, String message, ImpostorPublicGameState state) {
            return new ImpostorRealtimeEvent(type, groupId, gameId, message, Instant.now(), state);
        }
    }
}
