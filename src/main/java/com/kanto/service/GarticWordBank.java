package com.kanto.service;

import org.springframework.stereotype.Component;

import java.text.Normalizer;
import java.util.*;
import java.util.concurrent.ThreadLocalRandom;

@Component
public class GarticWordBank {

    public record WordEntry(String word, String category) {}

    private static final List<WordEntry> WORDS = List.of(
            // Churrasco & Comida
            new WordEntry("Churrasco", "Comida"),
            new WordEntry("Picanha", "Comida"),
            new WordEntry("Pizza", "Comida"),
            new WordEntry("Hambúrguer", "Comida"),
            new WordEntry("Coxinha", "Comida"),
            new WordEntry("Brigadeiro", "Comida"),
            new WordEntry("Sorvete", "Comida"),
            new WordEntry("Abacaxi", "Comida"),
            new WordEntry("Melancia", "Comida"),
            new WordEntry("Banana", "Comida"),
            new WordEntry("Pipoca", "Comida"),
            new WordEntry("Cerveja", "Bebida"),
            new WordEntry("Caipirinha", "Bebida"),
            new WordEntry("Café", "Bebida"),
            new WordEntry("Bolo", "Comida"),
            new WordEntry("Queijo", "Comida"),
            new WordEntry("Pastel", "Comida"),
            new WordEntry("Pão de Queijo", "Comida"),
            new WordEntry("Feijoada", "Comida"),
            new WordEntry("Espetinho", "Comida"),
            new WordEntry("Cachorro Quente", "Comida"),
            new WordEntry("Morango", "Comida"),
            new WordEntry("Cenoura", "Comida"),
            new WordEntry("Ovo Frito", "Comida"),
            new WordEntry("Batata Frita", "Comida"),
            new WordEntry("Sushi", "Comida"),
            new WordEntry("Laranja", "Comida"),
            new WordEntry("Uva", "Comida"),
            new WordEntry("Macarrão", "Comida"),
            new WordEntry("Pudim", "Comida"),

            // Animais
            new WordEntry("Cachorro", "Animal"),
            new WordEntry("Gato", "Animal"),
            new WordEntry("Elefante", "Animal"),
            new WordEntry("Girafa", "Animal"),
            new WordEntry("Leão", "Animal"),
            new WordEntry("Tubarão", "Animal"),
            new WordEntry("Borboleta", "Animal"),
            new WordEntry("Tartaruga", "Animal"),
            new WordEntry("Pinguim", "Animal"),
            new WordEntry("Macaco", "Animal"),
            new WordEntry("Cobra", "Animal"),
            new WordEntry("Coruja", "Animal"),
            new WordEntry("Baleia", "Animal"),
            new WordEntry("Polvo", "Animal"),
            new WordEntry("Cavalo", "Animal"),
            new WordEntry("Vaca", "Animal"),
            new WordEntry("Porco", "Animal"),
            new WordEntry("Galinha", "Animal"),
            new WordEntry("Jacaré", "Animal"),
            new WordEntry("Abelha", "Animal"),
            new WordEntry("Aranha", "Animal"),
            new WordEntry("Sapo", "Animal"),
            new WordEntry("Coelho", "Animal"),
            new WordEntry("Urso", "Animal"),
            new WordEntry("Peixe", "Animal"),
            new WordEntry("Papagaio", "Animal"),
            new WordEntry("Dinossauro", "Animal"),
            new WordEntry("Caranguejo", "Animal"),
            new WordEntry("Golfinho", "Animal"),
            new WordEntry("Camelo", "Animal"),

            // Objetos & Casa
            new WordEntry("Violão", "Música"),
            new WordEntry("Microfone", "Música"),
            new WordEntry("Bateria", "Música"),
            new WordEntry("Piano", "Música"),
            new WordEntry("Televisão", "Objeto"),
            new WordEntry("Celular", "Objeto"),
            new WordEntry("Relógio", "Objeto"),
            new WordEntry("Óculos", "Objeto"),
            new WordEntry("Guarda-Chuva", "Objeto"),
            new WordEntry("Chave", "Objeto"),
            new WordEntry("Cadeira", "Objeto"),
            new WordEntry("Sofá", "Objeto"),
            new WordEntry("Geladeira", "Objeto"),
            new WordEntry("Churrasqueira", "Objeto"),
            new WordEntry("Lâmpada", "Objeto"),
            new WordEntry("Tesoura", "Objeto"),
            new WordEntry("Escova de Dente", "Objeto"),
            new WordEntry("Mochila", "Objeto"),
            new WordEntry("Sapato", "Objeto"),
            new WordEntry("Chapéu", "Objeto"),
            new WordEntry("Câmera", "Objeto"),
            new WordEntry("Livro", "Objeto"),
            new WordEntry("Lápis", "Objeto"),
            new WordEntry("Vela", "Objeto"),
            new WordEntry("Espelho", "Objeto"),
            new WordEntry("Ventilador", "Objeto"),
            new WordEntry("Panela", "Objeto"),
            new WordEntry("Copo", "Objeto"),
            new WordEntry("Garfo", "Objeto"),
            new WordEntry("Martelo", "Objeto"),
            new WordEntry("Escada", "Objeto"),
            new WordEntry("Bola de Futebol", "Esporte"),
            new WordEntry("Bicicleta", "Transporte"),
            new WordEntry("Carro", "Transporte"),
            new WordEntry("Avião", "Transporte"),
            new WordEntry("Barco", "Transporte"),
            new WordEntry("Foguete", "Transporte"),
            new WordEntry("Helicóptero", "Transporte"),
            new WordEntry("Trem", "Transporte"),
            new WordEntry("Ônibus", "Transporte"),
            new WordEntry("Moto", "Transporte"),
            new WordEntry("Submarino", "Transporte"),

            // Natureza & Lugares
            new WordEntry("Praia", "Lugar"),
            new WordEntry("Montanha", "Natureza"),
            new WordEntry("Vulcão", "Natureza"),
            new WordEntry("Arco-Íris", "Natureza"),
            new WordEntry("Sol", "Natureza"),
            new WordEntry("Lua", "Natureza"),
            new WordEntry("Estrela", "Natureza"),
            new WordEntry("Árvore", "Natureza"),
            new WordEntry("Flor", "Natureza"),
            new WordEntry("Cacto", "Natureza"),
            new WordEntry("Cachoeira", "Natureza"),
            new WordEntry("Ilha", "Lugar"),
            new WordEntry("Castelo", "Lugar"),
            new WordEntry("Igreja", "Lugar"),
            new WordEntry("Hospital", "Lugar"),
            new WordEntry("Escola", "Lugar"),
            new WordEntry("Piscina", "Lugar"),
            new WordEntry("Estádio", "Lugar"),
            new WordEntry("Circo", "Lugar"),
            new WordEntry("Farol", "Lugar"),
            new WordEntry("Pirâmide", "Lugar"),
            new WordEntry("Ponte", "Lugar"),
            new WordEntry("Casa", "Lugar"),
            new WordEntry("Prédio", "Lugar"),

            // Profissões, Personagens & Diversão
            new WordEntry("Bombeiro", "Profissão"),
            new WordEntry("Médico", "Profissão"),
            new WordEntry("Astronauta", "Profissão"),
            new WordEntry("Palhaço", "Personagem"),
            new WordEntry("Pirata", "Personagem"),
            new WordEntry("Super-Herói", "Personagem"),
            new WordEntry("Fantasma", "Personagem"),
            new WordEntry("Robô", "Personagem"),
            new WordEntry("Sereia", "Personagem"),
            new WordEntry("Vampiro", "Personagem"),
            new WordEntry("Papai Noel", "Personagem"),
            new WordEntry("Bruxa", "Personagem"),
            new WordEntry("Rei", "Personagem"),
            new WordEntry("Chef de Cozinha", "Profissão"),
            new WordEntry("Policial", "Profissão"),
            new WordEntry("Dentista", "Profissão"),
            new WordEntry("Cantor", "Profissão"),
            new WordEntry("Jogador de Futebol", "Profissão"),

            // Ações & Conceitos
            new WordEntry("Nadar", "Ação"),
            new WordEntry("Dormir", "Ação"),
            new WordEntry("Dançar", "Ação"),
            new WordEntry("Cantar", "Ação"),
            new WordEntry("Pescar", "Ação"),
            new WordEntry("Surfar", "Esporte"),
            new WordEntry("Acampar", "Ação"),
            new WordEntry("Chover", "Natureza"),
            new WordEntry("Fogueira", "Natureza"),
            new WordEntry("Coração", "Símbolo"),
            new WordEntry("Coroa", "Objeto"),
            new WordEntry("Diamante", "Objeto"),
            new WordEntry("Presente", "Objeto"),
            new WordEntry("Balão", "Objeto"),
            new WordEntry("Troféu", "Esporte"),
            new WordEntry("Âncora", "Objeto")
    );

    public WordEntry pickRandom(Set<String> alreadyUsedNormalized) {
        List<WordEntry> candidates = WORDS.stream()
                .filter(w -> !alreadyUsedNormalized.contains(normalize(w.word())))
                .toList();
        List<WordEntry> pool = candidates.isEmpty() ? WORDS : candidates;
        return pool.get(ThreadLocalRandom.current().nextInt(pool.size()));
    }

    public static String normalize(String input) {
        if (input == null) return "";
        String decomposed = Normalizer.normalize(input.trim().toLowerCase(Locale.ROOT), Normalizer.Form.NFD);
        String noAccents = decomposed.replaceAll("\\p{InCombiningDiacriticalMarks}+", "");
        return noAccents.replaceAll("[-_]+", " ").replaceAll("\\s+", " ").trim();
    }

    public static boolean isExactMatch(String guess, String answer) {
        String g = normalize(guess);
        String a = normalize(answer);
        return !g.isEmpty() && g.equals(a);
    }

    public static boolean isCloseMatch(String guess, String answer) {
        String g = normalize(guess);
        String a = normalize(answer);
        if (g.length() < 4 || a.length() < 4) return false;
        if (Math.abs(g.length() - a.length()) > 1) return false;
        return levenshtein(g, a) == 1;
    }

    public static String buildHint(String word, Set<Integer> revealedIndices) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < word.length(); i++) {
            char c = word.charAt(i);
            if (c == ' ' || c == '-') {
                sb.append(c == ' ' ? "   " : " - ");
            } else if (revealedIndices.contains(i)) {
                sb.append(Character.toUpperCase(c)).append(' ');
            } else {
                sb.append("_ ");
            }
        }
        return sb.toString().trim();
    }

    private static int levenshtein(String a, String b) {
        int[] prev = new int[b.length() + 1];
        int[] curr = new int[b.length() + 1];
        for (int j = 0; j <= b.length(); j++) prev[j] = j;
        for (int i = 1; i <= a.length(); i++) {
            curr[0] = i;
            for (int j = 1; j <= b.length(); j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                curr[j] = Math.min(Math.min(curr[j - 1] + 1, prev[j] + 1), prev[j - 1] + cost);
            }
            int[] tmp = prev;
            prev = curr;
            curr = tmp;
        }
        return prev[b.length()];
    }
}
