package com.kanto.service;

import com.kanto.domain.AuditAction;
import com.kanto.domain.KaraokeGroup;
import com.kanto.domain.QueueAuditLog;
import com.kanto.domain.User;
import com.kanto.dto.AuditLogResponse;
import com.kanto.repository.QueueAuditLogRepository;
import com.kanto.security.GroupAuthorizationService;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Service
public class AuditLogService {

    private final QueueAuditLogRepository auditLogRepository;
    private final GroupAuthorizationService authorizationService;
    private final ObjectMapper objectMapper;

    public AuditLogService(
            QueueAuditLogRepository auditLogRepository,
            GroupAuthorizationService authorizationService,
            ObjectMapper objectMapper
    ) {
        this.auditLogRepository = auditLogRepository;
        this.authorizationService = authorizationService;
        this.objectMapper = objectMapper;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public QueueAuditLog record(
            KaraokeGroup group,
            User actor,
            AuditAction action,
            String summary,
            String details,
            Object beforeState,
            Object afterState
    ) {
        QueueAuditLog entry = new QueueAuditLog();
        entry.setGroup(group);
        entry.setUser(actor);
        entry.setAction(action);
        entry.setSummary(summary);
        entry.setDetails(details);
        entry.setBeforeState(toJson(beforeState));
        entry.setAfterState(toJson(afterState));
        return auditLogRepository.save(entry);
    }

    @Transactional(readOnly = true)
    public List<AuditLogResponse> getHistory(
            Long groupId,
            Long requesterUserId,
            Long filterUserId,
            AuditAction filterAction,
            Instant from,
            Instant to,
            int limit
    ) {
        authorizationService.requireMembership(groupId, requesterUserId);
        int safeLimit = Math.max(1, Math.min(limit, 200));

        Specification<QueueAuditLog> spec = (root, query, cb) -> {
            if (query != null && !Long.class.equals(query.getResultType()) && !long.class.equals(query.getResultType())) {
                root.fetch("user", JoinType.INNER);
            }
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("group").get("id"), groupId));
            if (filterUserId != null) {
                predicates.add(cb.equal(root.get("user").get("id"), filterUserId));
            }
            if (filterAction != null) {
                predicates.add(cb.equal(root.get("action"), filterAction));
            }
            if (from != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), from));
            }
            if (to != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), to));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };

        PageRequest pageable = PageRequest.of(
                0,
                safeLimit,
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"))
        );

        return auditLogRepository.findAll(spec, pageable)
                .getContent()
                .stream()
                .map(AuditLogResponse::from)
                .toList();
    }

    private String toJson(Object value) {
        if (value == null) return null;
        if (value instanceof String s) return s;
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            return String.valueOf(value);
        }
    }
}
