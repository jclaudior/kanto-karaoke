package com.kanto.dto;

import com.kanto.domain.AuditAction;
import com.kanto.domain.QueueAuditLog;

import java.time.Instant;

public record AuditLogResponse(
        Long id,
        Long groupId,
        Long userId,
        String userDisplayName,
        AuditAction action,
        String summary,
        String details,
        String beforeState,
        String afterState,
        Instant createdAt
) {
    public static AuditLogResponse from(QueueAuditLog log) {
        return new AuditLogResponse(
                log.getId(),
                log.getGroup().getId(),
                log.getUser().getId(),
                log.getUser().getDisplayName(),
                log.getAction(),
                log.getSummary(),
                log.getDetails(),
                log.getBeforeState(),
                log.getAfterState(),
                log.getCreatedAt()
        );
    }
}
