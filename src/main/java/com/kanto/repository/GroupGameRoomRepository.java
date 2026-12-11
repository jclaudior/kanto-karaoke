package com.kanto.repository;

import com.kanto.domain.GameProvider;
import com.kanto.domain.GroupGameRoom;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface GroupGameRoomRepository extends JpaRepository<GroupGameRoom, Long> {

    List<GroupGameRoom> findByGroupIdOrderByUpdatedAtDesc(Long groupId);

    Optional<GroupGameRoom> findByGroupIdAndGameProvider(Long groupId, GameProvider gameProvider);
}
