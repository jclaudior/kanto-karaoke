package com.kanto.repository;

import com.kanto.domain.KaraokeGroup;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface KaraokeGroupRepository extends JpaRepository<KaraokeGroup, Long> {
    Optional<KaraokeGroup> findByInviteCodeIgnoreCaseAndActiveTrue(String inviteCode);
    Optional<KaraokeGroup> findByIdAndActiveTrue(Long id);
    boolean existsBySlug(String slug);
    boolean existsByInviteCode(String inviteCode);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT g FROM KaraokeGroup g WHERE g.id = :id AND g.active = true")
    Optional<KaraokeGroup> findByIdForUpdate(@Param("id") Long id);
}
