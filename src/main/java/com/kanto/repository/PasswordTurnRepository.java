package com.kanto.repository;

import com.kanto.domain.PasswordTurn;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PasswordTurnRepository extends JpaRepository<PasswordTurn, Long> {

    List<PasswordTurn> findByMatchIdOrderByTurnNumberAsc(Long matchId);

    Optional<PasswordTurn> findFirstByMatchIdOrderByTurnNumberDesc(Long matchId);

    Optional<PasswordTurn> findByIdAndMatchId(Long id, Long matchId);
}
