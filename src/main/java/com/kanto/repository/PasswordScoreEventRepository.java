package com.kanto.repository;

import com.kanto.domain.PasswordScoreEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PasswordScoreEventRepository extends JpaRepository<PasswordScoreEvent, Long> {

    List<PasswordScoreEvent> findByMatchIdOrderByCreatedAtDescIdDesc(Long matchId);

    Optional<PasswordScoreEvent> findByIdAndMatchId(Long id, Long matchId);

    @Query("SELECT COALESCE(SUM(e.pointsDelta), 0) FROM PasswordScoreEvent e WHERE e.team.id = :teamId")
    int sumPointsByTeamId(@Param("teamId") Long teamId);
}
