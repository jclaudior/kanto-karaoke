package com.kanto.controller;

import com.kanto.dto.QueueDtos.*;
import com.kanto.security.KantoUserPrincipal;
import com.kanto.service.QueueService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/groups/{groupId}/queue")
public class QueueController {

    private final QueueService queueService;

    public QueueController(QueueService queueService) {
        this.queueService = queueService;
    }

    @GetMapping
    public QueueStateResponse getQueue(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return queueService.getQueueState(groupId, principal.getId());
    }

    @PostMapping("/items")
    public ResponseEntity<QueueStateResponse> addItem(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @Valid @RequestBody AddQueueItemRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(queueService.addSong(groupId, principal.getId(), request));
    }

    @DeleteMapping("/items/{itemId}")
    public QueueStateResponse removeItem(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long itemId
    ) {
        return queueService.removeSong(groupId, principal.getId(), itemId);
    }

    @PutMapping("/reorder")
    public QueueStateResponse reorder(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @Valid @RequestBody ReorderQueueRequest request
    ) {
        return queueService.reorderQueue(groupId, principal.getId(), request);
    }

    @PostMapping("/start")
    public QueueStateResponse startPlayback(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return queueService.startPlayback(groupId, principal.getId());
    }

    @PostMapping("/items/{itemId}/finish")
    public QueueStateResponse finishSong(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long itemId
    ) {
        return queueService.finishSong(groupId, principal.getId(), itemId);
    }

    @PostMapping("/skip")
    public QueueStateResponse skipSong(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return queueService.skipCurrentSong(groupId, principal.getId());
    }

    @PostMapping("/restart")
    public QueueStateResponse restartSong(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return queueService.restartCurrentSong(groupId, principal.getId());
    }

    @PostMapping("/items/{itemId}/play-now")
    public QueueStateResponse playNow(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long itemId
    ) {
        return queueService.playNow(groupId, principal.getId(), itemId);
    }

    @PostMapping("/items/{itemId}/error")
    public QueueStateResponse reportError(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @PathVariable Long itemId,
            @RequestBody(required = false) ReportPlaybackErrorRequest request
    ) {
        return queueService.reportPlaybackError(groupId, principal.getId(), itemId, request);
    }

    @DeleteMapping("/clear")
    public QueueStateResponse clearQueue(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return queueService.clearQueue(groupId, principal.getId());
    }
}
