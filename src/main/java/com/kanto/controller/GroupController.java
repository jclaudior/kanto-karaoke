package com.kanto.controller;

import com.kanto.dto.GroupDtos.*;
import com.kanto.security.KantoUserPrincipal;
import com.kanto.service.GroupService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/groups")
public class GroupController {

    private final GroupService groupService;

    public GroupController(GroupService groupService) {
        this.groupService = groupService;
    }

    @GetMapping
    public List<GroupSummaryResponse> listMyGroups(@AuthenticationPrincipal KantoUserPrincipal principal) {
        return groupService.listMyGroups(principal.getId());
    }

    @PostMapping
    public ResponseEntity<GroupDetailResponse> createGroup(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @Valid @RequestBody CreateGroupRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(groupService.createGroup(principal.getId(), request));
    }

    @PostMapping("/join")
    public GroupDetailResponse joinByInviteCode(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @Valid @RequestBody JoinGroupRequest request
    ) {
        return groupService.joinByInviteCode(principal.getId(), request);
    }

    @GetMapping("/{groupId}")
    public GroupDetailResponse getGroup(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return groupService.getGroupDetail(groupId, principal.getId());
    }

    @PutMapping("/{groupId}")
    public GroupDetailResponse updateGroup(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @Valid @RequestBody UpdateGroupRequest request
    ) {
        return groupService.updateGroup(groupId, principal.getId(), request);
    }

    @GetMapping("/{groupId}/members")
    public List<GroupMemberResponse> listMembers(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return groupService.listMembers(groupId, principal.getId());
    }

    @PutMapping("/{groupId}/members/{memberUserId}/role")
    public GroupMemberResponse updateMemberRole(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long memberUserId,
            @Valid @RequestBody UpdateMemberRoleRequest request
    ) {
        return groupService.updateMemberRole(groupId, principal.getId(), memberUserId, request);
    }

    @DeleteMapping("/{groupId}/members/{memberUserId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeMember(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long memberUserId
    ) {
        groupService.removeMember(groupId, principal.getId(), memberUserId);
    }

    @PutMapping("/{groupId}/settings")
    public GroupSettingsResponse updateSettings(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @Valid @RequestBody UpdateSettingsRequest request
    ) {
        return groupService.updateSettings(groupId, principal.getId(), request);
    }

    @PutMapping("/{groupId}/mode")
    public GroupSettingsResponse switchMode(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @Valid @RequestBody SwitchModeRequest request
    ) {
        return groupService.switchActiveMode(groupId, principal.getId(), request.mode());
    }
}
