package com.kanto.controller;

import com.kanto.security.KantoUserPrincipal;
import com.kanto.service.TvControlService;
import com.kanto.service.TvControlService.TvControlState;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/groups/{groupId}/tv-control")
public class TvControlController {

    public record SetPausedRequest(boolean paused) {}
    public record SetShowGamesRequest(boolean showGamesOnTv) {}
    public record SetGameSoundRequest(boolean gameSoundEnabled) {}

    private final TvControlService tvControlService;

    public TvControlController(TvControlService tvControlService) {
        this.tvControlService = tvControlService;
    }

    @GetMapping
    public TvControlState getState(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return tvControlService.getState(groupId, principal.getId());
    }

    @PostMapping("/pause")
    public TvControlState setPaused(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @RequestBody SetPausedRequest request
    ) {
        return tvControlService.setPaused(groupId, principal.getId(), request.paused());
    }

    @PostMapping("/games-display")
    public TvControlState setShowGamesOnTv(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @RequestBody SetShowGamesRequest request
    ) {
        return tvControlService.setShowGamesOnTv(groupId, principal.getId(), request.showGamesOnTv());
    }

    @PostMapping("/game-sound")
    public TvControlState setGameSoundEnabled(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @RequestBody SetGameSoundRequest request
    ) {
        return tvControlService.setGameSoundEnabled(groupId, principal.getId(), request.gameSoundEnabled());
    }
}
