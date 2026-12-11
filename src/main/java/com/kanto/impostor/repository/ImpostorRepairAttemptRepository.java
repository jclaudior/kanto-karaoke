package com.kanto.impostor.repository;

import com.kanto.impostor.domain.ImpostorRepairAttempt;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ImpostorRepairAttemptRepository extends JpaRepository<ImpostorRepairAttempt, Long> {

    Optional<ImpostorRepairAttempt> findByOperationId(String operationId);
}
