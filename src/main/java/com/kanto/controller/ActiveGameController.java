package com.kanto.controller;

import com.kanto.security.KantoUserPrincipal;
import com.kanto.service.ActiveGameService;
import com.kanto.service.ActiveGameService.ActiveGameStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/groups/{groupId}/games")
public class ActiveGameController {

    private final ActiveGameService activeGameService;

    public ActiveGameController(ActiveGameService activeGameService) {
        this.activeGameService = activeGameService;
    }

    @GetMapping("/active")
    public ActiveGameStatus getActiveGame(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return activeGameService.getActiveGameStatus(groupId, principal.getId());
    }
}
