package com.kanto.repository;

import com.kanto.domain.PasswordTeam;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PasswordTeamRepository extends JpaRepository<PasswordTeam, Long> {

    List<PasswordTeam> findByMatchIdOrderByTeamNumberAsc(Long matchId);

    Optional<PasswordTeam> findByMatchIdAndTeamNumber(Long matchId, int teamNumber);
}
