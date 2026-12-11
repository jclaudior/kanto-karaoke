package com.kanto.service;

import com.kanto.domain.GameProvider;
import com.kanto.exception.ApiException;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Valida estritamente URLs de salas de jogos permitidas.
 * Aceita apenas HTTPS em domínios oficiais e previamente autorizados do Gartic,
 * prevenindo phishing e redirecionamentos maliciosos.
 */
@Component
public class GameRoomUrlValidator {

    private static final Set<String> ALLOWED_GARTIC_HOSTS = Set.of(
            "gartic.io",
            "www.gartic.io",
            "garticphone.com",
            "www.garticphone.com",
            "gartic.com.br",
            "www.gartic.com.br",
            "gartic.com",
            "www.gartic.com"
    );

    private static final Pattern GARTIC_IO_PATH_CODE = Pattern.compile("^/([a-zA-Z0-9_-]{4,32})/?$");

    public String validateAndNormalizeUrl(GameProvider provider, String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            throw ApiException.badRequest("INVALID_GAME_URL", "Informe o link oficial da sala do jogo.");
        }

        String trimmed = rawUrl.trim();
        if (trimmed.contains(" ") || trimmed.contains("\n") || trimmed.contains("\r") || trimmed.contains("\t")) {
            throw ApiException.badRequest("INVALID_GAME_URL", "O link informado contém espaços inválidos.");
        }

        URI uri;
        try {
            uri = new URI(trimmed);
        } catch (URISyntaxException e) {
            throw ApiException.badRequest("INVALID_GAME_URL", "Link inválido. Cole a URL completa começando com https://.");
        }

        String scheme = uri.getScheme();
        if (scheme == null || !"https".equalsIgnoreCase(scheme)) {
            throw ApiException.badRequest(
                    "INVALID_GAME_URL",
                    "Apenas links seguros (https://) de domínios oficiais do Gartic são permitidos."
            );
        }

        if (uri.getRawUserInfo() != null) {
            throw ApiException.badRequest("INVALID_GAME_URL", "Formato de link não permitido.");
        }

        if (uri.getPort() != -1 && uri.getPort() != 443) {
            throw ApiException.badRequest("INVALID_GAME_URL", "Porta não permitida no link da sala.");
        }

        String host = uri.getHost();
        if (host == null || host.isBlank()) {
            throw ApiException.badRequest("INVALID_GAME_URL", "Domínio inválido no link informado.");
        }

        String normalizedHost = host.toLowerCase(Locale.ROOT);
        if (provider == GameProvider.GARTIC && !ALLOWED_GARTIC_HOSTS.contains(normalizedHost)) {
            throw ApiException.badRequest(
                    "INVALID_GAME_URL",
                    "Use apenas links oficiais do Gartic (gartic.io, garticphone.com, gartic.com.br ou gartic.com)."
            );
        }

        return uri.toASCIIString();
    }

    /**
     * Tenta extrair um código curto de convite da URL (ex.: https://gartic.io/0123abcd -> 0123abcd)
     * quando o administrador não informou um código manualmente.
     */
    public String extractRoomCodeIfPossible(GameProvider provider, String normalizedUrl) {
        if (provider != GameProvider.GARTIC || normalizedUrl == null) {
            return null;
        }
        try {
            URI uri = new URI(normalizedUrl);
            String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(Locale.ROOT);
            String path = uri.getPath();
            if ((host.equals("gartic.io") || host.equals("www.gartic.io")) && path != null) {
                Matcher matcher = GARTIC_IO_PATH_CODE.matcher(path);
                if (matcher.matches()) {
                    String candidate = matcher.group(1);
                    if (!Set.of("create", "rooms", "play", "login", "privacy", "terms").contains(candidate.toLowerCase(Locale.ROOT))) {
                        return candidate;
                    }
                }
            }
        } catch (URISyntaxException ignored) {
            return null;
        }
        return null;
    }
}
