package com.kanto.repository;

import com.kanto.domain.GroupSettings;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface GroupSettingsRepository extends JpaRepository<GroupSettings, Long> {
    Optional<GroupSettings> findByGroupId(Long groupId);
}
