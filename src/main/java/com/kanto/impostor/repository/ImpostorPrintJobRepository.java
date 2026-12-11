package com.kanto.impostor.repository;

import com.kanto.impostor.domain.ImpostorPrintJob;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ImpostorPrintJobRepository extends JpaRepository<ImpostorPrintJob, Long> {

    List<ImpostorPrintJob> findTop50ByGroupIdOrderByCreatedAtDesc(Long groupId);

    Optional<ImpostorPrintJob> findByIdAndGroupId(Long id, Long groupId);
}
