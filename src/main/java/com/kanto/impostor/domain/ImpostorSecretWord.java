package com.kanto.impostor.domain;

import com.kanto.domain.User;
import com.kanto.impostor.domain.ImpostorEnums.ImpostorWordType;
import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "impostor_secret_words")
public class ImpostorSecretWord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "game_id", nullable = false)
    private ImpostorGame game;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_user_id", nullable = false)
    private User owner;

    @Column(name = "word_round", nullable = false)
    private int wordRound;

    @Column(name = "word_text", nullable = false, length = 80)
    private String wordText;

    @Enumerated(EnumType.STRING)
    @Column(name = "word_type", nullable = false, length = 20)
    private ImpostorWordType wordType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "infected_by_user_id")
    private User infectedBy;

    @Column(name = "infected_at")
    private Instant infectedAt;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public ImpostorGame getGame() { return game; }
    public void setGame(ImpostorGame game) { this.game = game; }
    public User getOwner() { return owner; }
    public void setOwner(User owner) { this.owner = owner; }
    public int getWordRound() { return wordRound; }
    public void setWordRound(int wordRound) { this.wordRound = wordRound; }
    public String getWordText() { return wordText; }
    public void setWordText(String wordText) { this.wordText = wordText; }
    public ImpostorWordType getWordType() { return wordType; }
    public void setWordType(ImpostorWordType wordType) { this.wordType = wordType; }
    public User getInfectedBy() { return infectedBy; }
    public void setInfectedBy(User infectedBy) { this.infectedBy = infectedBy; }
    public Instant getInfectedAt() { return infectedAt; }
    public void setInfectedAt(Instant infectedAt) { this.infectedAt = infectedAt; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public Instant getCreatedAt() { return createdAt; }
}
