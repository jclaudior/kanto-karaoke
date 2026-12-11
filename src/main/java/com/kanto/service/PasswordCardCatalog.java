package com.kanto.service;

import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Catálogo inicial do KANTO Password com 36 cartas próprias (4 palavras por carta)
 * em português brasileiro, pensadas para encontros entre amigos e churrascos.
 */
@Component
public class PasswordCardCatalog {

    public record CatalogCard(int index, List<String> words) {}

    private static final List<List<String>> DECK = List.of(
            List.of("Avião", "Chocolate", "Academia", "Elefante"),
            List.of("Churrasco", "Praia", "Violão", "Relógio"),
            List.of("Picanha", "Futebol", "Cinema", "Abacaxi"),
            List.of("Caipirinha", "Montanha", "Microfone", "Tartaruga"),
            List.of("Brigadeiro", "Hospital", "Bicicleta", "Coruja"),
            List.of("Feijoada", "Carnaval", "Espelho", "Girafa"),
            List.of("Pão de Queijo", "Astronauta", "Guarda-Chuva", "Tubarão"),
            List.of("Sorvete", "Cachoeira", "Televisão", "Borboleta"),
            List.of("Coxinha", "Aeroporto", "Geladeira", "Pinguim"),
            List.of("Pipoca", "Biblioteca", "Chave", "Leão"),
            List.of("Cerveja", "Piscina", "Celular", "Cachorro"),
            List.of("Café", "Supermercado", "Mochila", "Gato"),
            List.of("Pizza", "Restaurante", "Óculos", "Cavalo"),
            List.of("Hambúrguer", "Estádio", "Lâmpada", "Macaco"),
            List.of("Melancia", "Circo", "Tesoura", "Polvo"),
            List.of("Pastel", "Escola", "Sofá", "Jacaré"),
            List.of("Pudim", "Padaria", "Câmera", "Abelha"),
            List.of("Morango", "Fazenda", "Ventilador", "Coelho"),
            List.of("Batata Frita", "Ilha", "Escada", "Golfinho"),
            List.of("Sushi", "Castelo", "Martelo", "Dinossauro"),
            List.of("Bolo", "Igreja", "Livro", "Papagaio"),
            List.of("Queijo", "Parque", "Sapato", "Baleia"),
            List.of("Banana", "Vulcão", "Chapéu", "Sapo"),
            List.of("Macarrão", "Ponte", "Vela", "Urso"),
            List.of("Espetinho", "Farol", "Panela", "Caranguejo"),
            List.of("Laranja", "Pirâmide", "Garfo", "Camelo"),
            List.of("Uva", "Shopping", "Cadeira", "Aranha"),
            List.of("Cenoura", "Teatro", "Lápis", "Peixe"),
            List.of("Fogueira", "Bombeiro", "Foguete", "Arco-Íris"),
            List.of("Samba", "Médico", "Submarino", "Estrela"),
            List.of("Pagode", "Pirata", "Helicóptero", "Coração"),
            List.of("Karaokê", "Palhaço", "Trem", "Diamante"),
            List.of("Sertanejo", "Dentista", "Barco", "Troféu"),
            List.of("Churrasqueira", "Policial", "Ônibus", "Âncora"),
            List.of("Cachorro Quente", "Cantor", "Moto", "Coroa"),
            List.of("Ovo Frito", "Sereia", "Balão", "Presente")
    );

    public int deckSize() {
        return DECK.size();
    }

    /**
     * Escolhe uma carta aleatória ainda não utilizada na partida;
     * só reutiliza cartas se todo o baralho já tiver sido esgotado.
     */
    public CatalogCard drawRandomCard(Set<Integer> usedIndexes) {
        List<Integer> available = new ArrayList<>();
        for (int i = 0; i < DECK.size(); i++) {
            if (!usedIndexes.contains(i)) {
                available.add(i);
            }
        }
        int chosenIndex = available.isEmpty()
                ? ThreadLocalRandom.current().nextInt(DECK.size())
                : available.get(ThreadLocalRandom.current().nextInt(available.size()));
        return new CatalogCard(chosenIndex, DECK.get(chosenIndex));
    }
}
