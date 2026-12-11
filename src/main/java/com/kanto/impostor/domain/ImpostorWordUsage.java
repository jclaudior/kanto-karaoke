package com.kanto.impostor.domain;

import com.kanto.domain.User;
import jakarta.persistence.*;

import java.time.Instant;

/**
 * Registro persistente de utilização de palavra de um participante por um jogador
 * dentro de um ciclo de palavras (word_round).
 * Garante que cada jogador só possa selecionar a palavra de um mesmo participante
 * uma vez por ciclo, preservando o histórico completo após renovação global.
 */
@Entity
@Table(
        name = "impostor_word_usages",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_impostor_word_usage_cycle",
                columnNames = {"game_id", "user_id", "word_owner_user_id", "word_round"}
        )
)
public class ImpostorWordUsage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "game_id", nullable = false)
    private ImpostorGame game;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "word_owner_user_id", nullable = false)
    private User wordOwner;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "word_id", nullable = false)
    private ImpostorSecretWord word;

    @Column(name = "word_text", nullable = false, length = 80)
    private String wordText;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "equipment_id", nullable = false)
    private ImpostorEquipment equipment;

    @Column(name = "word_round", nullable = false)
    private int wordRound;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public ImpostorGame getGame() { return game; }
    public void setGame(ImpostorGame game) { this.game = game; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public User getWordOwner() { return wordOwner; }
    public void setWordOwner(User wordOwner) { this.wordOwner = wordOwner; }
    public ImpostorSecretWord getWord() { return word; }
    public void setWord(ImpostorSecretWord word) { this.word = word; }
    public String getWordText() { return wordText; }
    public void setWordText(String wordText) { this.wordText = wordText; }
    public ImpostorEquipment getEquipment() { return equipment; }
    public void setEquipment(ImpostorEquipment equipment) { this.equipment = equipment; }
    public int getWordRound() { return wordRound; }
    public void setWordRound(int wordRound) { this.wordRound = wordRound; }
    public Instant getCreatedAt() { return createdAt; }
}
