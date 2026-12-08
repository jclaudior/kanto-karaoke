package com.kanto.security;

import com.kanto.domain.GroupMember;
import com.kanto.domain.GroupRole;
import com.kanto.exception.ApiException;
import com.kanto.repository.GroupMemberRepository;
import org.springframework.stereotype.Service;

@Service
public class GroupAuthorizationService {

    private final GroupMemberRepository groupMemberRepository;

    public GroupAuthorizationService(GroupMemberRepository groupMemberRepository) {
        this.groupMemberRepository = groupMemberRepository;
    }

    public GroupMember requireMembership(Long groupId, Long userId) {
        return groupMemberRepository.findActiveMembership(groupId, userId)
                .orElseThrow(() -> ApiException.forbidden("Você não participa deste grupo."));
    }

    public GroupMember requireAdmin(Long groupId, Long userId) {
        GroupMember member = requireMembership(groupId, userId);
        if (member.getRole() != GroupRole.ADMIN) {
            throw ApiException.forbidden("Apenas administradores podem realizar esta ação.");
        }
        return member;
    }

    public boolean isActiveMember(Long groupId, Long userId) {
        return groupMemberRepository.findActiveMembership(groupId, userId).isPresent();
    }
}
