package com.kanto.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public final class GarticDtos {

    private GarticDtos() {
    }

    public enum GarticStatus {
        IDLE,
        LOBBY,
        DRAWING,
        ROUND_END,
        FINISHED
    }

    public record StrokePoint(double x, double y) {}

    public record DrawingStroke(
            String id,
            @NotBlank @Size(max = 24) String color,
            @Min(1) @Max(40) double width,
            boolean eraser,
            @NotEmpty @Size(max = 1500) List<StrokePoint> points
    ) {}

    public record StartMatchRequest(
            @Min(1) @Max(10) Integer totalRounds,
            @Min(30) @Max(180) Integer roundDurationSeconds
    ) {}

    public record SubmitGuessRequest(
            @NotBlank(message = "Digite um palpite.")
            @Size(max = 120, message = "Palpite muito longo.")
            String text
    ) {}

    public record GarticPlayerView(
            Long userId,
            String displayName,
            int score,
            boolean guessedThisRound,
            boolean isDrawer,
            boolean isHost
    ) {}

    public record GarticGuessEntry(
            String id,
            Long userId,
            String displayName,
            String text,
            String kind, // GUESS | CORRECT | CLOSE | SYSTEM
            Instant timestamp
    ) {}

    public record GarticStateView(
            Long groupId,
            GarticStatus status,
            int roundNumber,
            int totalRounds,
            int roundDurationSeconds,
            Long roundEndsAtEpochMs,
            Long hostUserId,
            Long drawerUserId,
            String drawerDisplayName,
            String category,
            String wordHint,
            int wordLength,
            String revealedWord,
            String secretWord, // Populated ONLY in direct HTTP response for the current drawer; always null on broadcasts
            List<GarticPlayerView> players,
            List<GarticGuessEntry> guesses,
            List<DrawingStroke> strokes,
            String winnerDisplayName
    ) {}

    public record SubmitGuessResponse(
            String outcome, // CORRECT | CLOSE | WRONG | ALREADY_GUESSED
            int pointsAwarded,
            String feedback,
            GarticStateView state
    ) {}

    public record GarticRealtimeEvent(
            String type, // STATE_UPDATED | STROKE_ADDED | CANVAS_CLEARED | STROKE_UNDONE | GUESS_ADDED
            Long groupId,
            Instant timestamp,
            GarticStateView state,
            DrawingStroke stroke,
            GarticGuessEntry guess
    ) {
        public static GarticRealtimeEvent stateUpdated(Long groupId, GarticStateView state) {
            return new GarticRealtimeEvent("STATE_UPDATED", groupId, Instant.now(), state, null, null);
        }

        public static GarticRealtimeEvent strokeAdded(Long groupId, DrawingStroke stroke) {
            return new GarticRealtimeEvent("STROKE_ADDED", groupId, Instant.now(), null, stroke, null);
        }

        public static GarticRealtimeEvent guessAdded(Long groupId, GarticGuessEntry guess) {
            return new GarticRealtimeEvent("GUESS_ADDED", groupId, Instant.now(), null, null, guess);
        }
    }
}
