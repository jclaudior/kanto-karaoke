package com.kanto.repository;

import com.kanto.domain.PasswordCardWord;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PasswordCardWordRepository extends JpaRepository<PasswordCardWord, Long> {

    List<PasswordCardWord> findByTurnIdOrderByWordOrderAsc(Long turnId);

    Optional<PasswordCardWord> findByIdAndTurnId(Long id, Long turnId);
}
