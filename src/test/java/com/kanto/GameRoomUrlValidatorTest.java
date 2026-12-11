package com.kanto;

import com.kanto.domain.GameProvider;
import com.kanto.exception.ApiException;
import com.kanto.service.GameRoomUrlValidator;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class GameRoomUrlValidatorTest {

    private final GameRoomUrlValidator validator = new GameRoomUrlValidator();

    @Test
    void acceptsOfficialGarticHttpsUrlsAndExtractsCode() {
        String normalized = validator.validateAndNormalizeUrl(GameProvider.GARTIC, "https://gartic.io/0123abcd");
        assertThat(normalized).isEqualTo("https://gartic.io/0123abcd");
        assertThat(validator.extractRoomCodeIfPossible(GameProvider.GARTIC, normalized)).isEqualTo("0123abcd");

        assertThat(validator.validateAndNormalizeUrl(GameProvider.GARTIC, "https://garticphone.com/pt/?c=0123456789"))
                .isEqualTo("https://garticphone.com/pt/?c=0123456789");
        assertThat(validator.validateAndNormalizeUrl(GameProvider.GARTIC, "https://www.gartic.com.br/sala/123"))
                .isEqualTo("https://www.gartic.com.br/sala/123");
    }

    @Test
    void rejectsNonHttpsAndPhishingOrArbitraryDomains() {
        assertThatThrownBy(() -> validator.validateAndNormalizeUrl(GameProvider.GARTIC, "http://gartic.io/0123abcd"))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("https://");

        assertThatThrownBy(() -> validator.validateAndNormalizeUrl(GameProvider.GARTIC, "https://evil.com/gartic"))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("oficiais do Gartic");

        assertThatThrownBy(() -> validator.validateAndNormalizeUrl(GameProvider.GARTIC, "https://gartic.io.evil.com/0123abcd"))
                .isInstanceOf(ApiException.class);

        assertThatThrownBy(() -> validator.validateAndNormalizeUrl(GameProvider.GARTIC, "javascript:alert(1)"))
                .isInstanceOf(ApiException.class);

        assertThatThrownBy(() -> validator.validateAndNormalizeUrl(GameProvider.GARTIC, "https://user:pass@gartic.io/0123abcd"))
                .isInstanceOf(ApiException.class);
    }
}
