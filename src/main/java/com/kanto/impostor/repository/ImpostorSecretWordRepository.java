package com.kanto.impostor.repository;

import com.kanto.impostor.domain.ImpostorSecretWord;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ImpostorSecretWordRepository extends JpaRepository<ImpostorSecretWord, Long> {

    List<ImpostorSecretWord> findByGameIdAndActiveTrue(Long gameId);

    List<ImpostorSecretWord> findByGameIdOrderByWordRoundDescIdAsc(Long gameId);

    Optional<ImpostorSecretWord> findByGameIdAndOwnerIdAndActiveTrue(Long gameId, Long ownerId);

    Optional<ImpostorSecretWord> findByIdAndGameIdAndActiveTrue(Long id, Long gameId);
}
