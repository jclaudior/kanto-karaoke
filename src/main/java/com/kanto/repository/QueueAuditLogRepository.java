package com.kanto.repository;

import com.kanto.domain.QueueAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface QueueAuditLogRepository
        extends JpaRepository<QueueAuditLog, Long>, JpaSpecificationExecutor<QueueAuditLog> {
}
