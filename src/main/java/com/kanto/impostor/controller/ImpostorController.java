package com.kanto.impostor.controller;

import com.kanto.impostor.dto.ImpostorDtos.*;
import com.kanto.impostor.service.ImpostorEquipmentService;
import com.kanto.impostor.service.ImpostorGameService;
import com.kanto.security.KantoUserPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
public class ImpostorController {

    private final ImpostorGameService gameService;
    private final ImpostorEquipmentService equipmentService;

    public ImpostorController(ImpostorGameService gameService, ImpostorEquipmentService equipmentService) {
        this.gameService = gameService;
        this.equipmentService = equipmentService;
    }

    // ===== Permanent Equipment CRUD & Print Jobs =====

    @GetMapping("/api/groups/{groupId}/impostor/equipments")
    public List<EquipmentResponse> listEquipments(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return equipmentService.listEquipments(groupId, principal.getId());
    }

    @PostMapping("/api/groups/{groupId}/impostor/equipments")
    public ResponseEntity<EquipmentResponse> createEquipment(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @Valid @RequestBody CreateEquipmentRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(equipmentService.createEquipment(groupId, principal.getId(), request));
    }

    @PostMapping("/api/groups/{groupId}/impostor/equipments/seed-defaults")
    public List<EquipmentResponse> seedDefaultEquipments(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return equipmentService.seedDefaultEquipments(groupId, principal.getId());
    }

    @PutMapping("/api/groups/{groupId}/impostor/equipments/{equipmentId}")
    public EquipmentResponse updateEquipment(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long equipmentId,
            @Valid @RequestBody UpdateEquipmentRequest request
    ) {
        return equipmentService.updateEquipment(groupId, equipmentId, principal.getId(), request);
    }

    @GetMapping("/api/groups/{groupId}/impostor/print-jobs")
    public List<PrintJobResponse> listPrintJobs(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return equipmentService.listPrintJobs(groupId, principal.getId());
    }

    @PostMapping("/api/groups/{groupId}/impostor/print-jobs")
    public ResponseEntity<PrintJobResponse> recordPrintJob(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @Valid @RequestBody RecordPrintJobRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(equipmentService.recordPrintJob(groupId, principal.getId(), request));
    }

    @PatchMapping("/api/groups/{groupId}/impostor/print-jobs/{jobId}")
    public PrintJobResponse updatePrintJobStatus(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long jobId,
            @Valid @RequestBody UpdatePrintJobStatusRequest request
    ) {
        return equipmentService.updatePrintJobStatus(groupId, jobId, principal.getId(), request);
    }

    // ===== Permanent QR Code Scan Endpoint =====

    @GetMapping("/api/impostor/equipamento/{code}")
    public EquipmentScanResponse scanEquipment(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable String code
    ) {
        return gameService.scanEquipmentByCode(code, principal.getId());
    }

    // ===== Game Lifecycle & Gameplay =====

    @GetMapping("/api/groups/{groupId}/impostor/current")
    public ResponseEntity<ImpostorPublicGameState> getCurrentGame(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        ImpostorPublicGameState state = gameService.getCurrentGame(groupId, principal.getId());
        if (state == null) {
            return ResponseEntity.noContent().build();
        }
        return ResponseEntity.ok(state);
    }

    @GetMapping("/api/groups/{groupId}/impostor/games/{gameId}")
    public ImpostorPublicGameState getGame(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long gameId
    ) {
        return gameService.getGameById(groupId, gameId, principal.getId());
    }

    @GetMapping("/api/groups/{groupId}/impostor/games/{gameId}/me")
    public ImpostorMySecretView getMySecret(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long gameId
    ) {
        return gameService.getMySecret(groupId, gameId, principal.getId());
    }

    @PostMapping("/api/groups/{groupId}/impostor/games")
    public ResponseEntity<ImpostorPublicGameState> createGame(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @Valid @RequestBody CreateImpostorGameRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(gameService.createGame(groupId, principal.getId(), request));
    }

    @PostMapping("/api/groups/{groupId}/impostor/games/{gameId}/join")
    public ImpostorPublicGameState joinLobby(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long gameId
    ) {
        return gameService.joinLobby(groupId, gameId, principal.getId());
    }

    @PostMapping("/api/groups/{groupId}/impostor/games/{gameId}/leave")
    public ImpostorPublicGameState leaveLobby(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long gameId
    ) {
        return gameService.leaveLobby(groupId, gameId, principal.getId());
    }

    @PostMapping("/api/groups/{groupId}/impostor/games/{gameId}/test-players")
    public ImpostorPublicGameState addTestPlayers(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long gameId,
            @Valid @RequestBody(required = false) AddTestPlayersRequest request
    ) {
        return gameService.addTestPlayers(groupId, gameId, principal.getId(), request);
    }

    @DeleteMapping("/api/groups/{groupId}/impostor/games/{gameId}/players/{targetUserId}")
    public ImpostorPublicGameState removeLobbyPlayer(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long gameId,
            @PathVariable Long targetUserId
    ) {
        return gameService.removeLobbyPlayer(groupId, gameId, principal.getId(), targetUserId);
    }

    @PostMapping("/api/groups/{groupId}/impostor/games/{gameId}/start")
    public ImpostorPublicGameState startGame(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long gameId,
            @RequestBody(required = false) StartImpostorGameRequest request
    ) {
        Long forceImpostorUserId = request != null ? request.forceImpostorUserId() : null;
        return gameService.startGame(groupId, gameId, principal.getId(), forceImpostorUserId);
    }

    @PostMapping("/api/groups/{groupId}/impostor/games/{gameId}/cancel")
    public ImpostorPublicGameState cancelGame(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long gameId
    ) {
        return gameService.cancelGame(groupId, gameId, principal.getId());
    }

    @PostMapping("/api/groups/{groupId}/impostor/games/{gameId}/infect")
    public ImpostorMySecretView infectWord(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long gameId,
            @Valid @RequestBody InfectWordRequest request
    ) {
        return gameService.infectWord(groupId, gameId, principal.getId(), request.targetUserId());
    }

    @PostMapping("/api/groups/{groupId}/impostor/games/{gameId}/equipments/{code}/sabotage")
    public ImpostorPublicGameState scheduleSabotage(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long gameId,
            @PathVariable String code,
            @Valid @RequestBody ScheduleSabotageRequest request
    ) {
        return gameService.scheduleSabotage(groupId, gameId, code, principal.getId(), request.secretWord());
    }

    @PostMapping("/api/groups/{groupId}/impostor/games/{gameId}/equipments/{code}/repair")
    public RepairResultResponse submitRepair(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long gameId,
            @PathVariable String code,
            @Valid @RequestBody SubmitRepairRequest request
    ) {
        return gameService.submitRepair(groupId, gameId, code, principal.getId(), request);
    }

    @PostMapping("/api/groups/{groupId}/impostor/games/{gameId}/emergency-meeting")
    public ImpostorPublicGameState callEmergencyMeeting(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long gameId
    ) {
        return gameService.callEmergencyMeeting(groupId, gameId, principal.getId());
    }

    @PostMapping("/api/groups/{groupId}/impostor/games/{gameId}/vote")
    public ImpostorPublicGameState castVote(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long gameId,
            @RequestBody(required = false) CastVoteRequest request
    ) {
        return gameService.castVote(groupId, gameId, principal.getId(), request);
    }

    @PostMapping("/api/groups/{groupId}/impostor/games/{gameId}/advance")
    public ImpostorPublicGameState advancePhase(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long gameId
    ) {
        return gameService.advancePhase(groupId, gameId, principal.getId());
    }
}
