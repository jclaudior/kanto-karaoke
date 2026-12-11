package com.kanto.impostor.repository;

import com.kanto.impostor.domain.ImpostorEquipment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ImpostorEquipmentRepository extends JpaRepository<ImpostorEquipment, Long> {

    List<ImpostorEquipment> findByGroupIdOrderByNameAsc(Long groupId);

    List<ImpostorEquipment> findByGroupIdAndActiveTrueOrderByNameAsc(Long groupId);

    Optional<ImpostorEquipment> findByIdAndGroupId(Long id, Long groupId);

    Optional<ImpostorEquipment> findByCodeIgnoreCase(String code);
}
