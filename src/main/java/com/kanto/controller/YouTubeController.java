package com.kanto.controller;

import com.kanto.domain.QueueMode;
import com.kanto.dto.YouTubeDtos.YouTubeSearchResponse;
import com.kanto.dto.YouTubeDtos.YouTubeStatusResponse;
import com.kanto.dto.YouTubeDtos.YouTubeVideoResult;
import com.kanto.security.KantoUserPrincipal;
import com.kanto.service.YouTubeSearchService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class YouTubeController {

    private final YouTubeSearchService youTubeSearchService;

    public YouTubeController(YouTubeSearchService youTubeSearchService) {
        this.youTubeSearchService = youTubeSearchService;
    }

    @GetMapping("/youtube/status")
    public YouTubeStatusResponse status() {
        return new YouTubeStatusResponse(youTubeSearchService.isConfigured());
    }

    @GetMapping("/groups/{groupId}/youtube/search")
    public YouTubeSearchResponse search(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @RequestParam("q") String query,
            @RequestParam(value = "mode", defaultValue = "KARAOKE") QueueMode mode
    ) {
        return youTubeSearchService.search(groupId, principal.getId(), query, mode);
    }

    @GetMapping("/groups/{groupId}/youtube/resolve")
    public YouTubeVideoResult resolveUrl(
            @AuthenticationPrincipal KantoUserPrincipal principal,
            @PathVariable Long groupId,
            @RequestParam("url") String url
    ) {
        return youTubeSearchService.resolveByUrl(groupId, principal.getId(), url);
    }
}
