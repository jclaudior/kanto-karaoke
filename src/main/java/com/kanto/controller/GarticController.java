package com.kanto.controller;

import com.kanto.dto.GarticDtos.*;
import com.kanto.security.KantoUserPrincipal;
import com.kanto.service.GarticGameService;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/groups/{groupId}/gartic")
public class GarticController {

    private final GarticGameService garticGameService;

    public GarticController(GarticGameService garticGameService) {
        this.garticGameService = garticGameService;
    }

    @GetMapping
    public GarticStateView getState(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return garticGameService.getState(groupId, principal.getId());
    }

    @PostMapping("/join")
    public GarticStateView createOrJoin(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return garticGameService.createOrJoin(groupId, principal.getId());
    }

    @PostMapping("/leave")
    public GarticStateView leave(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return garticGameService.leave(groupId, principal.getId());
    }

    @PostMapping("/start")
    public GarticStateView startMatch(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @RequestBody(required = false) @Valid StartMatchRequest request
    ) {
        return garticGameService.startMatch(groupId, principal.getId(), request);
    }

    @PostMapping("/strokes")
    public GarticStateView addStroke(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @Valid @RequestBody DrawingStroke stroke
    ) {
        return garticGameService.addStroke(groupId, principal.getId(), stroke);
    }

    @PostMapping("/undo")
    public GarticStateView undoStroke(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return garticGameService.undoStroke(groupId, principal.getId());
    }

    @PostMapping("/clear")
    public GarticStateView clearCanvas(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return garticGameService.clearCanvas(groupId, principal.getId());
    }

    @PostMapping("/guess")
    public SubmitGuessResponse submitGuess(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @Valid @RequestBody SubmitGuessRequest request
    ) {
        return garticGameService.submitGuess(groupId, principal.getId(), request.text());
    }

    @PostMapping("/skip")
    public GarticStateView skipTurn(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return garticGameService.skipTurn(groupId, principal.getId());
    }

    @PostMapping("/end")
    public GarticStateView endMatch(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return garticGameService.endMatch(groupId, principal.getId());
    }
}
