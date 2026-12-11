package com.kanto.impostor.repository;

import com.kanto.impostor.domain.ImpostorVote;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ImpostorVoteRepository extends JpaRepository<ImpostorVote, Long> {

    List<ImpostorVote> findByMeetingId(Long meetingId);

    Optional<ImpostorVote> findByMeetingIdAndVoterId(Long meetingId, Long voterId);

    long countByMeetingId(Long meetingId);
}
