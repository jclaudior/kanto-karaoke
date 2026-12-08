package com.kanto.repository;

import com.kanto.domain.QueueItem;
import com.kanto.domain.QueueItemStatus;
import com.kanto.domain.QueueMode;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface QueueItemRepository extends JpaRepository<QueueItem, Long> {

    @Query("SELECT q FROM QueueItem q JOIN FETCH q.requestedBy WHERE q.group.id = :groupId AND q.queueType = :queueType AND q.status = :status ORDER BY q.position ASC, q.id ASC")
    List<QueueItem> findByGroupIdAndQueueTypeAndStatusOrdered(
            @Param("groupId") Long groupId,
            @Param("queueType") QueueMode queueType,
            @Param("status") QueueItemStatus status
    );

    @Query("SELECT q FROM QueueItem q JOIN FETCH q.requestedBy WHERE q.group.id = :groupId AND q.queueType = :queueType AND q.status = 'PLAYING'")
    Optional<QueueItem> findCurrentPlaying(@Param("groupId") Long groupId, @Param("queueType") QueueMode queueType);

    @Query("SELECT q FROM QueueItem q JOIN FETCH q.requestedBy WHERE q.id = :itemId AND q.group.id = :groupId")
    Optional<QueueItem> findByIdAndGroupId(@Param("itemId") Long itemId, @Param("groupId") Long groupId);

    boolean existsByGroupIdAndQueueTypeAndVideoIdAndStatusIn(
            Long groupId, QueueMode queueType, String videoId, Collection<QueueItemStatus> statuses
    );

    long countByGroupIdAndQueueTypeAndRequestedByIdAndStatus(
            Long groupId, QueueMode queueType, Long userId, QueueItemStatus status
    );

    long countByGroupIdAndQueueTypeAndStatus(Long groupId, QueueMode queueType, QueueItemStatus status);

    long countByGroupIdAndStatus(Long groupId, QueueItemStatus status);
}
