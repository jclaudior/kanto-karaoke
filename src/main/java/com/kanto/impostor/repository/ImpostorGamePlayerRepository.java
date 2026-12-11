package com.kanto.impostor.repository;

import com.kanto.impostor.domain.ImpostorGamePlayer;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ImpostorGamePlayerRepository extends JpaRepository<ImpostorGamePlayer, Long> {

    List<ImpostorGamePlayer> findByGameIdOrderByJoinedAtAsc(Long gameId);

    Optional<ImpostorGamePlayer> findByGameIdAndUserId(Long gameId, Long userId);
}
