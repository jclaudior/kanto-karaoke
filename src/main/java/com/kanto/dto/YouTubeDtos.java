package com.kanto.dto;

import java.util.List;

public final class YouTubeDtos {

    private YouTubeDtos() {}

    public record YouTubeVideoResult(
            String videoId,
            String title,
            String channelTitle,
            String thumbnailUrl,
            Integer durationSeconds,
            boolean embeddable
    ) {}

    public record YouTubeSearchResponse(
            String query,
            boolean cached,
            List<YouTubeVideoResult> items
    ) {}

    public record YouTubeStatusResponse(
            boolean configured
    ) {}
}
