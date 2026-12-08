package com.kanto.service;

import com.kanto.dto.YouTubeDtos.YouTubeVideoResult;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class YouTubeSearchServiceTest {

    @Test
    void buildKaraokeQuery_AppendsKaraokeForTitlesAndLyricSnippets() {
        assertThat(YouTubeSearchService.buildKaraokeQuery("Evidências"))
                .isEqualTo("Evidências karaoke");
        assertThat(YouTubeSearchService.buildKaraokeQuery("nessa loucura de dizer que não te quero"))
                .isEqualTo("nessa loucura de dizer que não te quero karaoke");
    }

    @Test
    void buildKaraokeQuery_DoesNotDuplicateWhenUserAlreadyTypedKaraokeTerm() {
        assertThat(YouTubeSearchService.buildKaraokeQuery("Evidências karaokê"))
                .isEqualTo("Evidências karaokê");
        assertThat(YouTubeSearchService.buildKaraokeQuery("Anna Julia videokê"))
                .isEqualTo("Anna Julia videokê");
        assertThat(YouTubeSearchService.buildKaraokeQuery("Tempo Perdido playback"))
                .isEqualTo("Tempo Perdido playback");
    }

    @Test
    void rankForKaraoke_PrioritizesKaraokeVersionsOverLessonsAndShorts() {
        YouTubeVideoResult lesson = new YouTubeVideoResult(
                "v1", "Como tocar Evidências no violão - Aula completa", "Cifra Club", "t1", 400, true
        );
        YouTubeVideoResult karaoke = new YouTubeVideoResult(
                "v2", "Evidências - Chitãozinho e Xororó (Karaokê Oficial)", "Karaokê Brasil", "t2", 280, true
        );
        YouTubeVideoResult shortClip = new YouTubeVideoResult(
                "v3", "Evidências #shorts", "Clips", "t3", 30, true
        );

        List<YouTubeVideoResult> ranked = YouTubeSearchService.rankForKaraoke(List.of(lesson, shortClip, karaoke));
        assertThat(ranked.get(0).videoId()).isEqualTo("v2");
    }

    @Test
    void extractVideoId_SupportsAllYouTubeUrlFormats() {
        assertThat(YouTubeSearchService.extractVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"))
                .isEqualTo("dQw4w9WgXcQ");
        assertThat(YouTubeSearchService.extractVideoId("https://youtu.be/dQw4w9WgXcQ?si=abc"))
                .isEqualTo("dQw4w9WgXcQ");
        assertThat(YouTubeSearchService.extractVideoId("https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=RD"))
                .isEqualTo("dQw4w9WgXcQ");
        assertThat(YouTubeSearchService.extractVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ"))
                .isEqualTo("dQw4w9WgXcQ");
        assertThat(YouTubeSearchService.extractVideoId("dQw4w9WgXcQ"))
                .isEqualTo("dQw4w9WgXcQ");
        assertThat(YouTubeSearchService.extractVideoId("https://example.com/not-youtube"))
                .isNull();
    }

    @Test
    void extractPlaylistId_SupportsPlaylistUrls() {
        assertThat(YouTubeSearchService.extractPlaylistId(
                "https://youtube.com/playlist?list=PL5wl5yzGMF7eRbA49R1HbpTXjq2c1rTDL&si=d4m36Nv685_IXhrR"
        )).isEqualTo("PL5wl5yzGMF7eRbA49R1HbpTXjq2c1rTDL");
        assertThat(YouTubeSearchService.extractPlaylistId(
                "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL5wl5yzGMF7eRbA49R1HbpTXjq2c1rTDL"
        )).isEqualTo("PL5wl5yzGMF7eRbA49R1HbpTXjq2c1rTDL");
        assertThat(YouTubeSearchService.extractPlaylistId("https://youtu.be/dQw4w9WgXcQ"))
                .isNull();
    }
}
