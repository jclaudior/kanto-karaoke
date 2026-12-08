package com.kanto.service;

import com.kanto.domain.QueueMode;
import com.kanto.dto.YouTubeDtos.YouTubeSearchResponse;
import com.kanto.dto.YouTubeDtos.YouTubeVideoResult;
import com.kanto.exception.ApiException;
import com.kanto.security.GroupAuthorizationService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.HtmlUtils;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class YouTubeSearchService {

    private static final Logger log = LoggerFactory.getLogger(YouTubeSearchService.class);
    private static final Pattern KARAOKE_TERM_PATTERN = Pattern.compile(
            "\\b(karaoke|videoke|playback|instrumental|sing\\s*along)\\b",
            Pattern.CASE_INSENSITIVE
    );
    private static final Pattern NON_KARAOKE_PENALTY_PATTERN = Pattern.compile(
            "(#shorts|\\bshorts\\b|\\baula\\b|\\bcomo tocar\\b|\\btutorial\\b|\\breact\\b|\\breacao\\b|\\bcifra\\b|\\btablatura\\b|\\bpodcast\\b|\\bentrevista\\b)",
            Pattern.CASE_INSENSITIVE
    );
    private static final Pattern YOUTUBE_URL_ID_PATTERN = Pattern.compile(
            "(?:youtube\\.com/(?:watch\\?(?:.*&)?v=|embed/|shorts/|live/)|youtu\\.be/)([a-zA-Z0-9_-]{11})"
    );
    private static final Pattern RAW_VIDEO_ID_PATTERN = Pattern.compile("^[a-zA-Z0-9_-]{11}$");
    private static final Pattern YOUTUBE_PLAYLIST_ID_PATTERN = Pattern.compile("[?&]list=([a-zA-Z0-9_-]{10,64})");

    private final GroupAuthorizationService authorizationService;
    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String apiKey;
    private final String apiBaseUrl;
    private final long cacheTtlSeconds;
    private final int maxResults;

    private final Map<String, CacheEntry> cache = new ConcurrentHashMap<>();
    private volatile List<YouTubeVideoResult> cachedChurrascoPlaylist;

    public YouTubeSearchService(
            GroupAuthorizationService authorizationService,
            ObjectMapper objectMapper,
            @Value("${kanto.youtube.api-key:}") String apiKey,
            @Value("${kanto.youtube.api-base-url:https://www.googleapis.com/youtube/v3}") String apiBaseUrl,
            @Value("${kanto.youtube.search-cache-ttl-seconds:300}") long cacheTtlSeconds,
            @Value("${kanto.youtube.max-results:12}") int maxResults
    ) {
        this.authorizationService = authorizationService;
        this.objectMapper = objectMapper;
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.apiBaseUrl = apiBaseUrl;
        this.cacheTtlSeconds = cacheTtlSeconds;
        this.maxResults = Math.max(1, Math.min(maxResults, 20));
        this.restClient = RestClient.builder().build();
    }

    public boolean isConfigured() {
        return !apiKey.isBlank();
    }

    public YouTubeVideoResult resolveByUrl(Long groupId, Long userId, String rawUrlOrId) {
        authorizationService.requireMembership(groupId, userId);

        String videoId = extractVideoId(rawUrlOrId);
        if (videoId == null) {
            throw ApiException.badRequest(
                    "INVALID_YOUTUBE_URL",
                    "Link do YouTube inválido. Cole uma URL como https://www.youtube.com/watch?v=... ou https://youtu.be/..."
            );
        }

        if (isConfigured()) {
            YouTubeVideoResult fromApi = fetchSingleVideoFromApi(videoId);
            if (fromApi != null) {
                if (!fromApi.embeddable()) {
                    throw ApiException.badRequest(
                            "VIDEO_NOT_EMBEDDABLE",
                            "Este vídeo não permite reprodução incorporada na TV. Tente outra versão karaokê."
                    );
                }
                return fromApi;
            }
        }

        YouTubeVideoResult fromOembed = fetchSingleVideoFromOembed(videoId);
        if (fromOembed != null) {
            return fromOembed;
        }

        throw ApiException.notFound("Não foi possível encontrar este vídeo no YouTube. Verifique o link informado.");
    }

    static String extractVideoId(String rawInput) {
        if (rawInput == null) return null;
        String trimmed = rawInput.trim();
        if (trimmed.isEmpty()) return null;
        if (RAW_VIDEO_ID_PATTERN.matcher(trimmed).matches()) {
            return trimmed;
        }
        var matcher = YOUTUBE_URL_ID_PATTERN.matcher(trimmed);
        if (matcher.find()) {
            return matcher.group(1);
        }
        return null;
    }

    static String extractPlaylistId(String rawInput) {
        if (rawInput == null) return null;
        String trimmed = rawInput.trim();
        if (trimmed.isEmpty()) return null;
        var matcher = YOUTUBE_PLAYLIST_ID_PATTERN.matcher(trimmed);
        if (matcher.find()) {
            return matcher.group(1);
        }
        return null;
    }

    public List<YouTubeVideoResult> resolvePlaylistByUrl(Long groupId, Long userId, String rawUrl, int maxItems) {
        authorizationService.requireMembership(groupId, userId);

        String playlistId = extractPlaylistId(rawUrl);
        if (playlistId == null) {
            throw ApiException.badRequest(
                    "INVALID_PLAYLIST_URL",
                    "Link de playlist do YouTube inválido. Cole um link como https://youtube.com/playlist?list=..."
            );
        }

        if (!isConfigured()) {
            throw ApiException.serviceUnavailable(
                    "YOUTUBE_NOT_CONFIGURED",
                    "A chave YOUTUBE_API_KEY precisa estar configurada no servidor para importar playlists do YouTube."
            );
        }

        int limit = Math.max(1, Math.min(maxItems, 50));
        URI uri = UriComponentsBuilder.fromUriString(apiBaseUrl + "/playlistItems")
                .queryParam("part", "snippet,contentDetails")
                .queryParam("playlistId", playlistId)
                .queryParam("maxResults", limit)
                .queryParam("key", apiKey)
                .build()
                .encode()
                .toUri();

        JsonNode root = executeYouTubeGet(uri);
        JsonNode itemsNode = root.path("items");
        if (!itemsNode.isArray() || itemsNode.isEmpty()) {
            throw ApiException.notFound("Nenhum vídeo público encontrado nesta playlist do YouTube.");
        }

        List<SnippetHolder> snippets = new ArrayList<>();
        for (JsonNode item : itemsNode) {
            JsonNode snippet = item.path("snippet");
            String videoId = item.path("contentDetails").path("videoId").asString("");
            if (videoId.isBlank()) {
                videoId = snippet.path("resourceId").path("videoId").asString("");
            }
            if (videoId.isBlank()) continue;

            String title = HtmlUtils.htmlUnescape(snippet.path("title").asString(""));
            if (title.isBlank() || "Private video".equalsIgnoreCase(title) || "Deleted video".equalsIgnoreCase(title)) {
                continue;
            }
            String channel = HtmlUtils.htmlUnescape(
                    snippet.path("videoOwnerChannelTitle").asString(
                            snippet.path("channelTitle").asString("Canal YouTube")
                    )
            );
            String thumb = pickThumbnail(snippet.path("thumbnails"), videoId);
            snippets.add(new SnippetHolder(videoId, title, channel, thumb));
        }

        if (snippets.isEmpty()) {
            throw ApiException.notFound("Os vídeos desta playlist estão privados ou indisponíveis.");
        }

        Map<String, VideoMeta> detailsMap = fetchVideoDetails(
                snippets.stream().map(SnippetHolder::videoId).collect(Collectors.joining(","))
        );

        List<YouTubeVideoResult> results = new ArrayList<>();
        for (SnippetHolder s : snippets) {
            VideoMeta meta = detailsMap.get(s.videoId());
            if (meta != null && !meta.embeddable()) {
                continue;
            }
            results.add(new YouTubeVideoResult(
                    s.videoId(),
                    s.title(),
                    s.channelTitle(),
                    s.thumbnailUrl(),
                    meta != null ? meta.durationSeconds() : null,
                    meta == null || meta.embeddable()
            ));
        }
        return results;
    }

    private YouTubeVideoResult fetchSingleVideoFromApi(String videoId) {
        try {
            URI uri = UriComponentsBuilder.fromUriString(apiBaseUrl + "/videos")
                    .queryParam("part", "snippet,contentDetails,status")
                    .queryParam("id", videoId)
                    .queryParam("key", apiKey)
                    .build()
                    .encode()
                    .toUri();
            JsonNode root = executeYouTubeGet(uri);
            JsonNode items = root.path("items");
            if (!items.isArray() || items.isEmpty()) {
                return null;
            }
            JsonNode item = items.get(0);
            JsonNode snippet = item.path("snippet");
            String title = HtmlUtils.htmlUnescape(snippet.path("title").asString("Vídeo do YouTube"));
            String channel = HtmlUtils.htmlUnescape(snippet.path("channelTitle").asString("Canal YouTube"));
            String thumb = pickThumbnail(snippet.path("thumbnails"), videoId);
            Integer duration = parseIsoDuration(item.path("contentDetails").path("duration").asString(""));
            boolean embeddable = item.path("status").path("embeddable").asBoolean(true);
            return new YouTubeVideoResult(videoId, title, channel, thumb, duration, embeddable);
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("Could not resolve video {} via Data API: {}", videoId, ex.getMessage());
            return null;
        }
    }

    private YouTubeVideoResult fetchSingleVideoFromOembed(String videoId) {
        try {
            URI oembedUri = UriComponentsBuilder.fromUriString("https://www.youtube.com/oembed")
                    .queryParam("url", "https://www.youtube.com/watch?v=" + videoId)
                    .queryParam("format", "json")
                    .build()
                    .encode()
                    .toUri();
            String body = restClient.get()
                    .uri(oembedUri)
                    .retrieve()
                    .body(String.class);
            JsonNode node = objectMapper.readTree(body);
            String title = HtmlUtils.htmlUnescape(node.path("title").asString("Vídeo do YouTube"));
            String channel = HtmlUtils.htmlUnescape(node.path("author_name").asString("Canal YouTube"));
            String thumb = node.path("thumbnail_url").asString("https://i.ytimg.com/vi/" + videoId + "/mqdefault.jpg");
            return new YouTubeVideoResult(videoId, title, channel, thumb, null, true);
        } catch (Exception ex) {
            log.warn("Could not resolve video {} via oEmbed: {}", videoId, ex.getMessage());
            return null;
        }
    }

    public YouTubeSearchResponse search(Long groupId, Long userId, String rawQuery) {
        return search(groupId, userId, rawQuery, QueueMode.KARAOKE);
    }

    public YouTubeSearchResponse search(Long groupId, Long userId, String rawQuery, QueueMode mode) {
        authorizationService.requireMembership(groupId, userId);

        QueueMode effectiveMode = mode == null ? QueueMode.KARAOKE : mode;
        String query = sanitizeQuery(rawQuery);
        if (query.length() < 2) {
            throw ApiException.badRequest("INVALID_QUERY", "Digite pelo menos 2 caracteres para pesquisar.");
        }
        if (query.length() > 120) {
            query = query.substring(0, 120);
        }

        if (!isConfigured()) {
            throw ApiException.serviceUnavailable(
                    "YOUTUBE_NOT_CONFIGURED",
                    "A chave YOUTUBE_API_KEY não está configurada no servidor. Configure a variável de ambiente YOUTUBE_API_KEY para pesquisar no YouTube."
            );
        }

        String effectiveQuery = effectiveMode == QueueMode.KARAOKE ? buildKaraokeQuery(query) : query;
        String cacheKey = effectiveMode.name() + ":" + normalizeForMatch(effectiveQuery);
        CacheEntry cached = cache.get(cacheKey);
        if (cached != null && !cached.isExpired()) {
            return new YouTubeSearchResponse(query, true, cached.items);
        }

        List<YouTubeVideoResult> results = fetchFromYouTube(effectiveQuery);
        if (effectiveMode == QueueMode.KARAOKE && results.isEmpty() && !effectiveQuery.equalsIgnoreCase(query)) {
            results = fetchFromYouTube(query + " letra");
        }
        if (effectiveMode == QueueMode.KARAOKE && results.isEmpty() && !effectiveQuery.equalsIgnoreCase(query)) {
            results = fetchFromYouTube(query);
        }

        List<YouTubeVideoResult> ranked = effectiveMode == QueueMode.KARAOKE
                ? rankForKaraoke(results)
                : rankForPlaylist(results);
        if (ranked.size() > maxResults) {
            ranked = ranked.subList(0, maxResults);
        }

        if (cache.size() > 300) {
            cache.entrySet().removeIf(e -> e.getValue().isExpired());
        }
        cache.put(cacheKey, new CacheEntry(ranked, Instant.now().plusSeconds(cacheTtlSeconds)));
        return new YouTubeSearchResponse(query, false, ranked);
    }

    public List<YouTubeVideoResult> resolveDefaultChurrascoPlaylist() {
        List<YouTubeVideoResult> existing = cachedChurrascoPlaylist;
        if (existing != null && !existing.isEmpty()) {
            return existing;
        }
        List<YouTubeVideoResult> resolved = new ArrayList<>();
        for (DefaultPlaylistCatalog.ChurrascoSeed seed : DefaultPlaylistCatalog.CHURRASCO_SEEDS) {
            YouTubeVideoResult found = null;
            if (isConfigured()) {
                try {
                    List<YouTubeVideoResult> hits = rankForPlaylist(fetchFromYouTube(seed.query() + " oficial", 4));
                    if (!hits.isEmpty()) {
                        found = hits.get(0);
                    }
                } catch (Exception ex) {
                    log.warn("Could not resolve default churrasco track '{}': {}", seed.query(), ex.getMessage());
                }
            }
            if (found != null) {
                resolved.add(found);
            } else {
                resolved.add(new YouTubeVideoResult(
                        seed.fallbackVideoId(),
                        seed.fallbackTitle(),
                        seed.fallbackChannel(),
                        seed.fallbackThumbnailUrl(),
                        seed.fallbackDurationSeconds(),
                        true
                ));
            }
        }
        if (isConfigured()) {
            cachedChurrascoPlaylist = List.copyOf(resolved);
        }
        return resolved;
    }

    static List<YouTubeVideoResult> rankForPlaylist(List<YouTubeVideoResult> items) {
        if (items.size() <= 1) return items;
        record Scored(YouTubeVideoResult item, int score, int originalIndex) {}
        List<Scored> scored = new ArrayList<>(items.size());
        for (int i = 0; i < items.size(); i++) {
            YouTubeVideoResult item = items.get(i);
            scored.add(new Scored(item, scorePlaylistRelevance(item), i));
        }
        scored.sort(Comparator.comparingInt(Scored::score).reversed().thenComparingInt(Scored::originalIndex));
        return scored.stream().map(Scored::item).toList();
    }

    static int scorePlaylistRelevance(YouTubeVideoResult item) {
        String titleNorm = normalizeForMatch(item.title());
        String channelNorm = normalizeForMatch(item.channelTitle());
        int score = 0;

        if (titleNorm.contains("oficial") || titleNorm.contains("official") || channelNorm.contains("vevo") || channelNorm.contains("topic")) {
            score += 25;
        }
        if (titleNorm.contains("clipe") || titleNorm.contains("ao vivo") || titleNorm.contains("audio")) {
            score += 12;
        }
        if (KARAOKE_TERM_PATTERN.matcher(titleNorm).find() || KARAOKE_TERM_PATTERN.matcher(channelNorm).find()) {
            score -= 40;
        }
        if (NON_KARAOKE_PENALTY_PATTERN.matcher(titleNorm).find()) {
            score -= 35;
        }
        if (item.durationSeconds() != null && item.durationSeconds() < 60) {
            score -= 20;
        }
        return score;
    }

    static String sanitizeQuery(String rawQuery) {
        if (rawQuery == null) return "";
        return rawQuery.replaceAll("\\s+", " ").trim();
    }

    static String buildKaraokeQuery(String userQuery) {
        String cleaned = sanitizeQuery(userQuery);
        if (cleaned.isBlank()) return "";
        String normalized = normalizeForMatch(cleaned);
        if (KARAOKE_TERM_PATTERN.matcher(normalized).find()) {
            return cleaned;
        }
        return cleaned + " karaoke";
    }

    static List<YouTubeVideoResult> rankForKaraoke(List<YouTubeVideoResult> items) {
        if (items.size() <= 1) return items;
        record Scored(YouTubeVideoResult item, int score, int originalIndex) {}
        List<Scored> scored = new ArrayList<>(items.size());
        for (int i = 0; i < items.size(); i++) {
            YouTubeVideoResult item = items.get(i);
            scored.add(new Scored(item, scoreKaraokeRelevance(item), i));
        }
        scored.sort(Comparator.comparingInt(Scored::score).reversed().thenComparingInt(Scored::originalIndex));
        return scored.stream().map(Scored::item).toList();
    }

    static int scoreKaraokeRelevance(YouTubeVideoResult item) {
        String titleNorm = normalizeForMatch(item.title());
        String channelNorm = normalizeForMatch(item.channelTitle());
        int score = 0;

        if (titleNorm.contains("karaoke") || titleNorm.contains("videoke")) {
            score += 40;
        }
        if (channelNorm.contains("karaoke") || channelNorm.contains("videoke") || channelNorm.contains("sing king")) {
            score += 20;
        }
        if (titleNorm.contains("playback") || titleNorm.contains("instrumental") || titleNorm.contains("sing along")) {
            score += 18;
        }
        if (titleNorm.contains("letra") || titleNorm.contains("lyrics")) {
            score += 8;
        }
        if (NON_KARAOKE_PENALTY_PATTERN.matcher(titleNorm).find()) {
            score -= 35;
        }
        if (item.durationSeconds() != null && item.durationSeconds() < 60) {
            score -= 20; // likely a short clip or preview
        }
        return score;
    }

    static String normalizeForMatch(String text) {
        if (text == null) return "";
        return Normalizer.normalize(text, Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .toLowerCase(Locale.ROOT);
    }

    private List<YouTubeVideoResult> fetchFromYouTube(String query) {
        return fetchFromYouTube(query, Math.min(maxResults + 6, 20));
    }

    private List<YouTubeVideoResult> fetchFromYouTube(String query, int fetchLimit) {
        URI searchUri = UriComponentsBuilder.fromUriString(apiBaseUrl + "/search")
                .queryParam("part", "snippet")
                .queryParam("type", "video")
                .queryParam("videoEmbeddable", "true")
                .queryParam("safeSearch", "moderate")
                .queryParam("relevanceLanguage", "pt")
                .queryParam("maxResults", fetchLimit)
                .queryParam("q", query)
                .queryParam("key", apiKey)
                .build()
                .encode()
                .toUri();

        JsonNode searchRoot = executeYouTubeGet(searchUri);
        JsonNode itemsNode = searchRoot.path("items");
        if (!itemsNode.isArray() || itemsNode.isEmpty()) {
            return List.of();
        }

        List<SnippetHolder> snippets = new ArrayList<>();
        for (JsonNode item : itemsNode) {
            String videoId = item.path("id").path("videoId").asString("");
            if (videoId.isBlank()) continue;
            JsonNode snippet = item.path("snippet");
            String title = HtmlUtils.htmlUnescape(snippet.path("title").asString("Sem título"));
            String channel = HtmlUtils.htmlUnescape(snippet.path("channelTitle").asString("Canal YouTube"));
            String thumb = pickThumbnail(snippet.path("thumbnails"), videoId);
            snippets.add(new SnippetHolder(videoId, title, channel, thumb));
        }

        if (snippets.isEmpty()) {
            return List.of();
        }

        Map<String, VideoMeta> detailsMap = fetchVideoDetails(
                snippets.stream().map(SnippetHolder::videoId).collect(Collectors.joining(","))
        );

        List<YouTubeVideoResult> results = new ArrayList<>();
        for (SnippetHolder s : snippets) {
            VideoMeta meta = detailsMap.get(s.videoId());
            if (meta != null && !meta.embeddable()) {
                continue;
            }
            results.add(new YouTubeVideoResult(
                    s.videoId(),
                    s.title(),
                    s.channelTitle(),
                    s.thumbnailUrl(),
                    meta != null ? meta.durationSeconds() : null,
                    meta == null || meta.embeddable()
            ));
        }
        return results;
    }

    private Map<String, VideoMeta> fetchVideoDetails(String idsCsv) {
        try {
            URI detailsUri = UriComponentsBuilder.fromUriString(apiBaseUrl + "/videos")
                    .queryParam("part", "contentDetails,status")
                    .queryParam("id", idsCsv)
                    .queryParam("key", apiKey)
                    .build()
                    .encode()
                    .toUri();

            JsonNode root = executeYouTubeGet(detailsUri);
            JsonNode items = root.path("items");
            Map<String, VideoMeta> map = new HashMap<>();
            if (items.isArray()) {
                for (JsonNode item : items) {
                    String id = item.path("id").asString("");
                    if (id.isBlank()) continue;
                    String isoDuration = item.path("contentDetails").path("duration").asString("");
                    Integer seconds = parseIsoDuration(isoDuration);
                    boolean embeddable = item.path("status").path("embeddable").asBoolean(true);
                    map.put(id, new VideoMeta(seconds, embeddable));
                }
            }
            return map;
        } catch (Exception ex) {
            log.warn("Could not enrich YouTube video details: {}", ex.getMessage());
            return Map.of();
        }
    }

    private JsonNode executeYouTubeGet(URI uri) {
        try {
            String body = restClient.get()
                    .uri(uri)
                    .retrieve()
                    .body(String.class);
            return objectMapper.readTree(body);
        } catch (HttpClientErrorException ex) {
            String responseBody = ex.getResponseBodyAsString();
            if (ex.getStatusCode().value() == 403 && responseBody != null && responseBody.contains("quotaExceeded")) {
                throw ApiException.tooManyRequests("Limite diário de cota da API do YouTube atingido. Tente novamente mais tarde.");
            }
            if (ex.getStatusCode().value() == 400 || ex.getStatusCode().value() == 403) {
                log.warn("YouTube API rejected request with status {}", ex.getStatusCode().value());
                throw ApiException.serviceUnavailable("YOUTUBE_API_ERROR", "Falha na autenticação ou permissão da API do YouTube.");
            }
            throw ApiException.serviceUnavailable("YOUTUBE_API_ERROR", "Não foi possível consultar o YouTube no momento.");
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("YouTube API communication error: {}", ex.getMessage());
            throw ApiException.serviceUnavailable("YOUTUBE_UNAVAILABLE", "Erro ao conectar com o YouTube. Tente novamente.");
        }
    }

    private String pickThumbnail(JsonNode thumbnails, String videoId) {
        String medium = thumbnails.path("medium").path("url").asString("");
        if (!medium.isBlank()) return medium;
        String high = thumbnails.path("high").path("url").asString("");
        if (!high.isBlank()) return high;
        String def = thumbnails.path("default").path("url").asString("");
        if (!def.isBlank()) return def;
        return "https://i.ytimg.com/vi/" + videoId + "/mqdefault.jpg";
    }

    static Integer parseIsoDuration(String iso) {
        if (iso == null || iso.isBlank()) return null;
        try {
            return (int) Duration.parse(iso).getSeconds();
        } catch (Exception e) {
            return null;
        }
    }

    private record SnippetHolder(String videoId, String title, String channelTitle, String thumbnailUrl) {}
    private record VideoMeta(Integer durationSeconds, boolean embeddable) {}
    private record CacheEntry(List<YouTubeVideoResult> items, Instant expiresAt) {
        boolean isExpired() {
            return Instant.now().isAfter(expiresAt);
        }
    }
}
