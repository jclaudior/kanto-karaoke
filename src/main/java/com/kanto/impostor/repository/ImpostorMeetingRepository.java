package com.kanto.impostor.repository;

import com.kanto.impostor.domain.ImpostorMeeting;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ImpostorMeetingRepository extends JpaRepository<ImpostorMeeting, Long> {

    List<ImpostorMeeting> findByGameIdOrderByMeetingNumberDesc(Long gameId);

    Optional<ImpostorMeeting> findFirstByGameIdOrderByMeetingNumberDesc(Long gameId);
}
