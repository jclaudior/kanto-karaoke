package com.kanto.impostor.repository;

import com.kanto.impostor.domain.ImpostorEnums.ImpostorEquipmentStatus;
import com.kanto.impostor.domain.ImpostorGameEquipment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface ImpostorGameEquipmentRepository extends JpaRepository<ImpostorGameEquipment, Long> {

    List<ImpostorGameEquipment> findByGameIdOrderByIdAsc(Long gameId);

    Optional<ImpostorGameEquipment> findByGameIdAndEquipmentId(Long gameId, Long equipmentId);

    Optional<ImpostorGameEquipment> findByGameIdAndEquipmentCodeIgnoreCase(Long gameId, String code);

    @Query("SELECT DISTINCT ge.game.id FROM ImpostorGameEquipment ge WHERE ge.status = :status AND ge.sabotageActivatesAt IS NOT NULL AND ge.sabotageActivatesAt <= :now")
    List<Long> findGameIdsWithDueSabotages(@Param("status") ImpostorEquipmentStatus status, @Param("now") Instant now);
}
