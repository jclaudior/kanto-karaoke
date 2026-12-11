package com.kanto.repository;

import com.kanto.domain.PasswordMatch;
import com.kanto.domain.PasswordMatchStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface PasswordMatchRepository extends JpaRepository<PasswordMatch, Long> {

    Optional<PasswordMatch> findFirstByGroupIdAndStatusOrderByCreatedAtDesc(Long groupId, PasswordMatchStatus status);

    Optional<PasswordMatch> findFirstByGroupIdOrderByCreatedAtDesc(Long groupId);

    Optional<PasswordMatch> findByIdAndGroupId(Long id, Long groupId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT m FROM PasswordMatch m WHERE m.id = :id AND m.group.id = :groupId")
    Optional<PasswordMatch> findByIdAndGroupIdForUpdate(@Param("id") Long id, @Param("groupId") Long groupId);
}
