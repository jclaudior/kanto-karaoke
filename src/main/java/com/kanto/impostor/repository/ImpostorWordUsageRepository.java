package com.kanto.impostor.repository;

import com.kanto.impostor.domain.ImpostorWordUsage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Set;

public interface ImpostorWordUsageRepository extends JpaRepository<ImpostorWordUsage, Long> {

    @Query("SELECT u.wordOwner.id FROM ImpostorWordUsage u WHERE u.game.id = :gameId AND u.user.id = :userId AND u.wordRound = :wordRound")
    Set<Long> findUsedWordOwnerIds(@Param("gameId") Long gameId, @Param("userId") Long userId, @Param("wordRound") int wordRound);

    boolean existsByGameIdAndUserIdAndWordOwnerIdAndWordRound(Long gameId, Long userId, Long wordOwnerId, int wordRound);

    List<ImpostorWordUsage> findByGameIdOrderByCreatedAtAsc(Long gameId);
}
