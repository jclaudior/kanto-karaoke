package com.kanto.impostor.service;

import org.springframework.stereotype.Component;

import java.text.Normalizer;
import java.util.*;

@Component
public class ImpostorWordBank {

    private static final List<String> WORDS = List.of(
            "PANTERA", "FOGUETE", "JANELA", "CASTELO", "VULCAO", "DIAMANTE", "SUBMARINO", "CHURRASCO",
            "BALEIA", "ESPELHO", "LANTERNA", "PIRAMIDE", "COMPASSO", "RELAMPAGO", "CORUJA", "ABACAXI",
            "VIOLAO", "FAROL", "GUITARRA", "OCEANO", "METEORO", "LABIRINTO", "TUBARAO", "MOCHILA",
            "ANCHORA", "PINGUIM", "CRISTAL", "TEMPESTADE", "CAVALO", "DRAGAO", "SATELITE", "CASCATA",
            "ORQUESTRA", "SERPENTE", "ESMERALDA", "CAPITAO", "TESOURO", "ESTACAO", "HORIZONTE", "CAVERNA",
            "FALCAO", "RELOGIO", "FLORESTA", "TRAMPOLIM", "DESERTO", "MAGNETO", "PLANETA", "COROA",
            "SAFIRA", "TORNADO", "GALAXIA", "PONTE", "CAMALEAO", "BUSSOLA", "CATEDRAL", "CHAVEIRO",
            "ASTRONAUTA", "ESCUDO", "TIGER", "ALVORADA", "CHIMINE", "FOGUEIRA", "MARINHEIRO", "COLISEU",
            "ORBITA", "TROVAO", "PAVAO", "GLACIAR", "MURALHA", "PALACIO", "ENGRENAGEM", "VENTANIA",
            "BARCO", "TREM", "AVIAO", "HELICOPTERO", "RADAR", "GERADOR", "TURBINA", "REATOR",
            "OXIGENIO", "ANTENA", "PAINEL", "CIRCUITO", "MODULO", "ESCOTILHA", "SENSOR", "BATERIA",
            "FUSIVEL", "VALVULA", "CALDEIRA", "COMPRESSOR", "FILTRO", "BOMBA", "TRANSMISSOR", "TERMINAL",
            "COFRE", "MAPA", "CODIGO", "SEGREDO", "SOMBRA", "NEBLINA", "ECLIPSE", "COMETA",
            "NEBULOSA", "ESTRELA", "LUAR", "AURORA", "CRATERA", "GRAVIDADE", "ASTEROIDE", "COSMOS"
    );

    public List<String> drawUniqueWords(int count, Set<String> previouslyUsed) {
        List<String> available = new ArrayList<>();
        for (String w : WORDS) {
            if (!previouslyUsed.contains(normalize(w))) {
                available.add(w);
            }
        }
        Collections.shuffle(available);
        if (available.size() < count) {
            List<String> fallback = new ArrayList<>(WORDS);
            Collections.shuffle(fallback);
            for (String w : fallback) {
                if (available.size() >= count) break;
                if (!available.contains(w)) available.add(w);
            }
        }
        return available.subList(0, Math.min(count, available.size()));
    }

    public static String normalize(String input) {
        if (input == null) return "";
        String decomposed = Normalizer.normalize(input.trim().toUpperCase(Locale.ROOT), Normalizer.Form.NFD);
        return decomposed.replaceAll("\\p{InCombiningDiacriticalMarks}+", "").replaceAll("\\s+", " ").trim();
    }
}
