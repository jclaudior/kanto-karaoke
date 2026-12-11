package com.kanto.dto;

import com.kanto.domain.GameProvider;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class GameRoomDtos {

    private GameRoomDtos() {
    }

    public record UpsertGameRoomRequest(
            @Size(max = 120, message = "O nome da sala deve ter no máximo 120 caracteres.")
            String roomName,

            @NotBlank(message = "Informe o link da sala do Gartic.")
            @Size(max = 500, message = "O link da sala deve ter no máximo 500 caracteres.")
            String roomUrl,

            @Size(max = 64, message = "O código da sala deve ter no máximo 64 caracteres.")
            String roomCode
    ) {}

    public record GameRoomResponse(
            Long id,
            Long groupId,
            GameProvider gameProvider,
            String roomName,
            String roomUrl,
            String roomCode,
            boolean active,
            Long createdByUserId,
            String createdByDisplayName,
            Instant createdAt,
            Instant updatedAt
    ) {}

    public record GameRoomRealtimeEvent(
            String type,
            Long groupId,
            GameProvider gameProvider,
            String actorDisplayName,
            String message,
            Instant timestamp,
            GameRoomResponse room
    ) {
        public static GameRoomRealtimeEvent of(
                String type,
                Long groupId,
                GameProvider gameProvider,
                String actorDisplayName,
                String message,
                GameRoomResponse room
        ) {
            return new GameRoomRealtimeEvent(type, groupId, gameProvider, actorDisplayName, message, Instant.now(), room);
        }
    }
}
