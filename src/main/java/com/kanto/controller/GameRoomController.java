package com.kanto.controller;

import com.kanto.domain.GameProvider;
import com.kanto.dto.GameRoomDtos.*;
import com.kanto.security.KantoUserPrincipal;
import com.kanto.service.GameRoomService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/groups/{groupId}/games")
public class GameRoomController {

    private final GameRoomService gameRoomService;

    public GameRoomController(GameRoomService gameRoomService) {
        this.gameRoomService = gameRoomService;
    }

    @GetMapping
    public List<GameRoomResponse> listRooms(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return gameRoomService.listRooms(groupId, principal.getId());
    }

    @PutMapping("/{provider}")
    public GameRoomResponse upsertRoom(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable GameProvider provider,
            @Valid @RequestBody UpsertGameRoomRequest request
    ) {
        return gameRoomService.upsertRoom(groupId, principal.getId(), provider, request);
    }

    @PostMapping("/{provider}/close")
    public GameRoomResponse closeRoom(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable GameProvider provider
    ) {
        return gameRoomService.closeRoom(groupId, principal.getId(), provider);
    }

    @DeleteMapping("/{provider}")
    public ResponseEntity<Void> removeRoom(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable GameProvider provider
    ) {
        gameRoomService.removeRoom(groupId, principal.getId(), provider);
        return ResponseEntity.noContent().build();
    }
}
