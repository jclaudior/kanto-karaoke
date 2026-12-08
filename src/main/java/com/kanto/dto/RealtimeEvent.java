package com.kanto.dto;

import java.time.Instant;

public record RealtimeEvent(
        String type,
        Long groupId,
        long queueVersion,
        String actorDisplayName,
        String message,
        Instant timestamp,
        Object payload
) {
    public static RealtimeEvent of(String type, Long groupId, long queueVersion, String actorDisplayName, String message, Object payload) {
        return new RealtimeEvent(type, groupId, queueVersion, actorDisplayName, message, Instant.now(), payload);
    }
}
