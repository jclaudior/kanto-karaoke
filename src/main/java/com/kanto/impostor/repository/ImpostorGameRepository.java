package com.kanto.impostor.repository;

import com.kanto.impostor.domain.ImpostorEnums.ImpostorGameStatus;
import com.kanto.impostor.domain.ImpostorGame;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ImpostorGameRepository extends JpaRepository<ImpostorGame, Long> {

    Optional<ImpostorGame> findFirstByGroupIdAndStatusInOrderByCreatedAtDesc(
            Long groupId, Collection<ImpostorGameStatus> statuses
    );

    Optional<ImpostorGame> findFirstByGroupIdOrderByCreatedAtDesc(Long groupId);

    Optional<ImpostorGame> findByIdAndGroupId(Long id, Long groupId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT g FROM ImpostorGame g WHERE g.id = :id AND g.group.id = :groupId")
    Optional<ImpostorGame> findByIdAndGroupIdForUpdate(@Param("id") Long id, @Param("groupId") Long groupId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT g FROM ImpostorGame g WHERE g.id = :id")
    Optional<ImpostorGame> findByIdForUpdate(@Param("id") Long id);

    @Query("SELECT g.id FROM ImpostorGame g WHERE g.status IN :statuses AND g.phaseEndsAt IS NOT NULL AND g.phaseEndsAt <= :now")
    List<Long> findIdsWithExpiredPhase(@Param("statuses") Collection<ImpostorGameStatus> statuses, @Param("now") Instant now);
}
