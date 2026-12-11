package com.kanto.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private final int authPerMinute;
    private final int searchPerMinute;
    private final int mutationPerMinute;

    private final Map<String, WindowCounter> counters = new ConcurrentHashMap<>();

    public RateLimitFilter(
            @Value("${kanto.rate-limit.auth-per-minute:60}") int authPerMinute,
            @Value("${kanto.rate-limit.search-per-minute:30}") int searchPerMinute,
            @Value("${kanto.rate-limit.mutation-per-minute:240}") int mutationPerMinute
    ) {
        this.authPerMinute = authPerMinute;
        this.searchPerMinute = searchPerMinute;
        this.mutationPerMinute = mutationPerMinute;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        String path = request.getRequestURI();
        String method = request.getMethod();

        int limit = resolveLimit(path, method);
        if (limit > 0) {
            String clientKey = resolveClientKey(request) + ":" + resolveBucket(path);
            if (!tryAcquire(clientKey, limit)) {
                response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
                response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                response.setCharacterEncoding("UTF-8");
                response.getWriter().write(
                        "{\"code\":\"RATE_LIMIT_EXCEEDED\",\"message\":\"Muitas requisições em pouco tempo. Aguarde alguns instantes.\"}"
                );
                return;
            }
        }
        filterChain.doFilter(request, response);
    }

    private int resolveLimit(String path, String method) {
        if (path.startsWith("/api/auth/login") || path.startsWith("/api/auth/register")) {
            return authPerMinute;
        }
        if (path.contains("/youtube/search")) {
            return searchPerMinute;
        }
        if (path.contains("/gartic/strokes")) {
            return 600;
        }
        if (path.startsWith("/api/groups/") && !"GET".equalsIgnoreCase(method)) {
            return mutationPerMinute;
        }
        return -1;
    }

    private String resolveBucket(String path) {
        if (path.startsWith("/api/auth/")) return "auth";
        if (path.contains("/youtube/search")) return "search";
        if (path.contains("/gartic/strokes")) return "gartic-strokes";
        return "mutation";
    }

    private String resolveClientKey(HttpServletRequest request) {
        if (request.getUserPrincipal() != null) {
            return "u:" + request.getUserPrincipal().getName();
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return "ip:" + forwarded.split(",")[0].trim();
        }
        return "ip:" + request.getRemoteAddr();
    }

    private boolean tryAcquire(String key, int limit) {
        long currentMinute = Instant.now().getEpochSecond() / 60;
        WindowCounter counter = counters.compute(key, (k, existing) -> {
            if (existing == null || existing.minute != currentMinute) {
                return new WindowCounter(currentMinute);
            }
            return existing;
        });
        if (counters.size() > 5000) {
            counters.entrySet().removeIf(e -> e.getValue().minute < currentMinute - 1);
        }
        return counter.count.incrementAndGet() <= limit;
    }

    private static final class WindowCounter {
        final long minute;
        final AtomicInteger count = new AtomicInteger(0);

        WindowCounter(long minute) {
            this.minute = minute;
        }
    }
}
