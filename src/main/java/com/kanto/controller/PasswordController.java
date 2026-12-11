package com.kanto.controller;

import com.kanto.dto.PasswordDtos.*;
import com.kanto.security.KantoUserPrincipal;
import com.kanto.service.PasswordGameService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/groups/{groupId}/password")
public class PasswordController {

    private final PasswordGameService passwordGameService;

    public PasswordController(PasswordGameService passwordGameService) {
        this.passwordGameService = passwordGameService;
    }

    @GetMapping("/current")
    public ResponseEntity<PasswordPublicStateResponse> getCurrentMatch(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        PasswordPublicStateResponse current = passwordGameService.getCurrentMatch(groupId, principal.getId());
        if (current == null) {
            return ResponseEntity.noContent().build();
        }
        return ResponseEntity.ok(current);
    }

    @GetMapping("/matches/{matchId}")
    public PasswordPublicStateResponse getMatch(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long matchId
    ) {
        return passwordGameService.getMatchById(groupId, matchId, principal.getId());
    }

    @GetMapping("/lobby")
    public PasswordLobbyView getLobby(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return passwordGameService.getLobby(groupId, principal.getId());
    }

    @PostMapping("/lobby/open")
    public PasswordLobbyView openLobby(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @RequestBody(required = false) @Valid OpenPasswordLobbyRequest request
    ) {
        return passwordGameService.openLobby(groupId, principal.getId(), request);
    }

    @PostMapping("/lobby/join")
    public PasswordLobbyView joinLobby(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @RequestBody(required = false) @Valid JoinPasswordLobbyRequest request
    ) {
        return passwordGameService.joinLobby(groupId, principal.getId(), request);
    }

    @PostMapping("/lobby/leave")
    public PasswordLobbyView leaveLobby(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return passwordGameService.leaveLobby(groupId, principal.getId());
    }

    @PostMapping("/lobby/cancel")
    public PasswordLobbyView cancelLobby(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return passwordGameService.cancelLobby(groupId, principal.getId());
    }

    @PostMapping("/lobby/start")
    public ResponseEntity<PasswordPublicStateResponse> startFromLobby(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(passwordGameService.startMatchFromLobby(groupId, principal.getId()));
    }

    @PostMapping("/matches")
    public ResponseEntity<PasswordPublicStateResponse> createMatch(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @Valid @RequestBody CreatePasswordMatchRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(passwordGameService.createMatch(groupId, principal.getId(), request));
    }

    @PostMapping("/matches/{matchId}/turns/{turnId}/ready")
    public PasswordSecretCardResponse confirmReady(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long matchId,
            @PathVariable Long turnId
    ) {
        return passwordGameService.confirmClueGiverReady(groupId, matchId, turnId, principal.getId());
    }

    @GetMapping("/matches/{matchId}/turns/{turnId}/secret-card")
    public PasswordSecretCardResponse getSecretCard(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long matchId,
            @PathVariable Long turnId
    ) {
        return passwordGameService.getSecretCard(groupId, matchId, turnId, principal.getId());
    }

    @PostMapping("/matches/{matchId}/turns/{turnId}/words/{wordId}/correct")
    public PasswordPublicStateResponse markWordCorrect(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long matchId,
            @PathVariable Long turnId,
            @PathVariable Long wordId
    ) {
        return passwordGameService.markWordCorrect(groupId, matchId, turnId, wordId, principal.getId());
    }

    @PostMapping("/matches/{matchId}/turns/{turnId}/words/{wordId}/skip")
    public PasswordPublicStateResponse skipWord(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long matchId,
            @PathVariable Long turnId,
            @PathVariable Long wordId
    ) {
        return passwordGameService.skipWord(groupId, matchId, turnId, wordId, principal.getId());
    }

    @PostMapping("/matches/{matchId}/turns/{turnId}/complete")
    public PasswordPublicStateResponse completeTurn(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long matchId,
            @PathVariable Long turnId
    ) {
        return passwordGameService.completeTurn(groupId, matchId, turnId, principal.getId());
    }

    @PostMapping("/matches/{matchId}/next-turn")
    public PasswordPublicStateResponse startNextTurn(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long matchId
    ) {
        return passwordGameService.startNextTurn(groupId, matchId, principal.getId());
    }

    @PostMapping("/matches/{matchId}/score-events/{eventId}/reverse")
    public PasswordPublicStateResponse reverseScoreEvent(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long matchId,
            @PathVariable Long eventId
    ) {
        return passwordGameService.reverseScoreEvent(groupId, matchId, eventId, principal.getId());
    }

    @PostMapping("/matches/{matchId}/finish")
    public PasswordPublicStateResponse finishMatch(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long matchId
    ) {
        return passwordGameService.finishMatch(groupId, matchId, principal.getId());
    }
}
