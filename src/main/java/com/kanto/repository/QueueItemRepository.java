package com.kanto.repository;

import com.kanto.domain.QueueItem;
import com.kanto.domain.QueueItemStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface QueueItemRepository extends JpaRepository<QueueItem, Long> {

    @Query("SELECT q FROM QueueItem q JOIN FETCH q.requestedBy WHERE q.group.id = :groupId AND q.status = :status ORDER BY q.position ASC, q.id ASC")
    List<QueueItem> findByGroupIdAndStatusOrdered(@Param("groupId") Long groupId, @Param("status") QueueItemStatus status);

    @Query("SELECT q FROM QueueItem q JOIN FETCH q.requestedBy WHERE q.group.id = :groupId AND q.status = 'PLAYING'")
    Optional<QueueItem> findCurrentPlaying(@Param("groupId") Long groupId);

    @Query("SELECT q FROM QueueItem q JOIN FETCH q.requestedBy WHERE q.group.id = :groupId AND q.status IN :statuses ORDER BY q.position ASC, q.id ASC")
    List<QueueItem> findByGroupIdAndStatusInOrdered(@Param("groupId") Long groupId, @Param("statuses") Collection<QueueItemStatus> statuses);

    @Query("SELECT q FROM QueueItem q JOIN FETCH q.requestedBy WHERE q.id = :itemId AND q.group.id = :groupId")
    Optional<QueueItem> findByIdAndGroupId(@Param("itemId") Long itemId, @Param("groupId") Long groupId);

    boolean existsByGroupIdAndVideoIdAndStatusIn(Long groupId, String videoId, Collection<QueueItemStatus> statuses);

    long countByGroupIdAndRequestedByIdAndStatus(Long groupId, Long userId, QueueItemStatus status);

    long countByGroupIdAndStatus(Long groupId, QueueItemStatus status);
}
