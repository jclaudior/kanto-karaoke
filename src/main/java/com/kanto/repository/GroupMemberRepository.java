package com.kanto.repository;

import com.kanto.domain.GroupMember;
import com.kanto.domain.GroupRole;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface GroupMemberRepository extends JpaRepository<GroupMember, Long> {

    @Query("SELECT gm FROM GroupMember gm JOIN FETCH gm.user JOIN FETCH gm.group WHERE gm.group.id = :groupId AND gm.user.id = :userId AND gm.active = true AND gm.group.active = true")
    Optional<GroupMember> findActiveMembership(@Param("groupId") Long groupId, @Param("userId") Long userId);

    Optional<GroupMember> findByGroupIdAndUserId(Long groupId, Long userId);

    @Query("SELECT gm FROM GroupMember gm JOIN FETCH gm.user WHERE gm.group.id = :groupId AND gm.active = true ORDER BY gm.role ASC, gm.joinedAt ASC")
    List<GroupMember> findActiveMembersByGroupId(@Param("groupId") Long groupId);

    @Query("SELECT gm FROM GroupMember gm JOIN FETCH gm.group g JOIN FETCH g.adminUser WHERE gm.user.id = :userId AND gm.active = true AND g.active = true ORDER BY gm.lastAccessedAt DESC")
    List<GroupMember> findActiveMembershipsByUserId(@Param("userId") Long userId);

    long countByGroupIdAndActiveTrue(Long groupId);

    long countByGroupIdAndRoleAndActiveTrue(Long groupId, GroupRole role);
}
