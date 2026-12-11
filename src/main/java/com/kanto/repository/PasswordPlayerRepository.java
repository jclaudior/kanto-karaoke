package com.kanto.repository;

import com.kanto.domain.PasswordPlayer;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PasswordPlayerRepository extends JpaRepository<PasswordPlayer, Long> {

    List<PasswordPlayer> findByMatchIdOrderByTeamIdAscPlayerOrderAsc(Long matchId);

    List<PasswordPlayer> findByTeamIdOrderByPlayerOrderAsc(Long teamId);
}
