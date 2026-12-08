package com.kanto.service;

import java.util.List;

/**
 * Curated Brazilian Churrasco playlist (Pagode, Sertanejo & Samba)
 * resolved dynamically via YouTube Data API (cached) with static fallback.
 */
public final class DefaultPlaylistCatalog {

    private DefaultPlaylistCatalog() {}

    public record ChurrascoSeed(String query, String fallbackVideoId, String fallbackTitle, String fallbackChannel, int fallbackDurationSeconds) {
        public String fallbackThumbnailUrl() {
            return "https://i.ytimg.com/vi/" + fallbackVideoId + "/hqdefault.jpg";
        }
    }

    public static final List<ChurrascoSeed> CHURRASCO_SEEDS = List.of(
            new ChurrascoSeed("Grupo Revelação Deixa Acontecer", "o3-lzz60i1I", "Grupo Revelação - Deixa Acontecer", "Grupo Revelação", 252),
            new ChurrascoSeed("Raça Negra Cheia de Manias", "c46iA2i1J5U", "Raça Negra - Cheia de Manias", "Raça Negra", 232),
            new ChurrascoSeed("Chitãozinho e Xororó Evidências", "ePjtnSPFWK8", "Chitãozinho & Xororó - Evidências", "Chitãozinho & Xororó", 279),
            new ChurrascoSeed("Zeca Pagodinho Deixa a Vida Me Levar", "oTRE75v3nFw", "Zeca Pagodinho - Deixa a Vida Me Levar", "Zeca Pagodinho", 258),
            new ChurrascoSeed("Exaltasamba Tá Vendo Aquela Lua", "6_2H56mQ9t8", "Exaltasamba - Tá Vendo Aquela Lua", "Exaltasamba", 215),
            new ChurrascoSeed("Bruno e Marrone Dormi na Praça", "mJ2s48_P0bQ", "Bruno & Marrone - Dormi na Praça", "Bruno & Marrone", 198),
            new ChurrascoSeed("Diogo Nogueira Pé na Areia", "a7fzkqLozwA", "Diogo Nogueira - Pé na Areia", "Diogo Nogueira", 224),
            new ChurrascoSeed("Jorge e Mateus Sosseguei", "vZ4k3G7aL2Q", "Jorge & Mateus - Sosseguei", "Jorge & Mateus", 196),
            new ChurrascoSeed("Grupo Revelação Tá Escrito", "b6vSf0cA9qY", "Grupo Revelação - Tá Escrito", "Grupo Revelação", 244),
            new ChurrascoSeed("Marília Mendonça Infiel", "eCyMh-mZ1B0", "Marília Mendonça - Infiel", "Marília Mendonça", 206)
    );
}
