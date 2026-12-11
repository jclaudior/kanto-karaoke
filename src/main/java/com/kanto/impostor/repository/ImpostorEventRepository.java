package com.kanto.impostor.repository;

import com.kanto.impostor.domain.ImpostorEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ImpostorEventRepository extends JpaRepository<ImpostorEvent, Long> {

    List<ImpostorEvent> findTop40ByGameIdAndPublicVisibleTrueOrderByCreatedAtDesc(Long gameId);

    List<ImpostorEvent> findTop100ByGameIdOrderByCreatedAtDesc(Long gameId);
}
