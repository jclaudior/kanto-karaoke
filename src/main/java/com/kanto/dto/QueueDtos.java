package com.kanto.dto;

import com.kanto.domain.QueueItem;
import com.kanto.domain.QueueItemStatus;
import com.kanto.domain.QueueMode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;

public final class QueueDtos {

    private QueueDtos() {}

    public record AddQueueItemRequest(
            @NotBlank(message = "Identificador do vídeo é obrigatório.")
            @Pattern(regexp = "^[a-zA-Z0-9_-]{6,32}$", message = "Identificador do vídeo YouTube inválido.")
            String videoId,

            @NotBlank(message = "Título da música é obrigatório.")
            @Size(max = 255, message = "Título muito longo.")
            String title,

            @NotBlank(message = "Miniatura é obrigatória.")
            @Size(max = 500, message = "URL da miniatura muito longa.")
            String thumbnailUrl,

            @NotBlank(message = "Nome do canal é obrigatório.")
            @Size(max = 180, message = "Nome do canal muito longo.")
            String channelTitle,

            Integer durationSeconds
    ) {}

    public record ReorderQueueRequest(
            @NotNull(message = "A versão atual da fila é obrigatória.")
            Long expectedVersion,

            @NotEmpty(message = "A nova ordem da fila não pode estar vazia.")
            List<Long> orderedItemIds
    ) {}

    public record ReportPlaybackErrorRequest(
            @Size(max = 255)
            String reason
    ) {}

    public record ImportPlaylistRequest(
            @NotBlank(message = "Informe o link da playlist do YouTube.")
            @Size(max = 500, message = "Link muito longo.")
            String url
    ) {}

    public record ImportPlaylistResponse(
            int addedCount,
            int skippedCount,
            QueueStateResponse queue
    ) {}

    public record QueueItemResponse(
            Long id,
            Long groupId,
            QueueMode queueType,
            String videoId,
            String title,
            String thumbnailUrl,
            String channelTitle,
            Integer durationSeconds,
            Long requestedByUserId,
            String requestedByDisplayName,
            int position,
            QueueItemStatus status,
            String errorReason,
            Instant createdAt,
            Instant startedAt,
            Instant finishedAt
    ) {
        public static QueueItemResponse from(QueueItem item) {
            return new QueueItemResponse(
                    item.getId(),
                    item.getGroup().getId(),
                    item.getQueueType(),
                    item.getVideoId(),
                    item.getTitle(),
                    item.getThumbnailUrl(),
                    item.getChannelTitle(),
                    item.getDurationSeconds(),
                    item.getRequestedBy().getId(),
                    item.getRequestedBy().getDisplayName(),
                    item.getPosition(),
                    item.getStatus(),
                    item.getErrorReason(),
                    item.getCreatedAt(),
                    item.getStartedAt(),
                    item.getFinishedAt()
            );
        }
    }

    public record QueueStateResponse(
            Long groupId,
            QueueMode queueType,
            long queueVersion,
            QueueItemResponse currentSong,
            List<QueueItemResponse> upcomingSongs,
            int totalPending
    ) {}
}
