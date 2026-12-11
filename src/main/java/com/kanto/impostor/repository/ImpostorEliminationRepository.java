package com.kanto.impostor.repository;

import com.kanto.impostor.domain.ImpostorElimination;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ImpostorEliminationRepository extends JpaRepository<ImpostorElimination, Long> {

    List<ImpostorElimination> findByGameIdOrderByCreatedAtDesc(Long gameId);
}
