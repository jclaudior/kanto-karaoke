package com.kanto.controller;

import com.kanto.domain.QueueMode;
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
            @PathVariable Long groupId,
            @RequestParam(value = "mode", defaultValue = "KARAOKE") QueueMode mode
    ) {
        return queueService.getQueueState(groupId, principal.getId(), mode);
    }

    @PostMapping("/items")
    public ResponseEntity<QueueStateResponse> addItem(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @RequestParam(value = "mode", defaultValue = "KARAOKE") QueueMode mode,
            @Valid @RequestBody AddQueueItemRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(queueService.addSong(groupId, principal.getId(), request, mode));
    }

    @PostMapping("/seed-churrasco")
    public QueueStateResponse seedChurrasco(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId
    ) {
        return queueService.seedChurrascoPlaylist(groupId, principal.getId());
    }

    @PostMapping("/import-playlist")
    public ResponseEntity<ImportPlaylistResponse> importPlaylist(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @RequestParam(value = "mode", defaultValue = "PLAYLIST") QueueMode mode,
            @Valid @RequestBody ImportPlaylistRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(queueService.importYouTubePlaylist(groupId, principal.getId(), request.url(), mode));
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
            @RequestParam(value = "mode", defaultValue = "KARAOKE") QueueMode mode,
            @Valid @RequestBody ReorderQueueRequest request
    ) {
        return queueService.reorderQueue(groupId, principal.getId(), request, mode);
    }

    @PostMapping("/start")
    public QueueStateResponse startPlayback(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @RequestParam(value = "mode", defaultValue = "KARAOKE") QueueMode mode
    ) {
        return queueService.startPlayback(groupId, principal.getId(), mode);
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
            @PathVariable Long groupId,
            @RequestParam(value = "mode", defaultValue = "KARAOKE") QueueMode mode
    ) {
        return queueService.skipCurrentSong(groupId, principal.getId(), mode);
    }

    @PostMapping("/restart")
    public QueueStateResponse restartSong(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @RequestParam(value = "mode", defaultValue = "KARAOKE") QueueMode mode
    ) {
        return queueService.restartCurrentSong(groupId, principal.getId(), mode);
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
            @PathVariable Long groupId,
            @RequestParam(value = "mode", defaultValue = "KARAOKE") QueueMode mode,
            @RequestParam(value = "includeCurrent", defaultValue = "false") boolean includeCurrent
    ) {
        return queueService.clearQueue(groupId, principal.getId(), mode, includeCurrent);
    }
}
