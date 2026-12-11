package com.kanto.impostor.domain;

import com.kanto.domain.User;
import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "impostor_eliminations")
public class ImpostorElimination {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "game_id", nullable = false)
    private ImpostorGame game;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "eliminated_user_id", nullable = false)
    private User eliminatedUser;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "equipment_id")
    private ImpostorEquipment equipment;

    @Column(name = "used_word_text", nullable = false, length = 80)
    private String usedWordText;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "word_owner_user_id")
    private User wordOwner;

    @Column(name = "word_type", nullable = false, length = 20)
    private String wordType;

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
    public User getEliminatedUser() { return eliminatedUser; }
    public void setEliminatedUser(User eliminatedUser) { this.eliminatedUser = eliminatedUser; }
    public ImpostorEquipment getEquipment() { return equipment; }
    public void setEquipment(ImpostorEquipment equipment) { this.equipment = equipment; }
    public String getUsedWordText() { return usedWordText; }
    public void setUsedWordText(String usedWordText) { this.usedWordText = usedWordText; }
    public User getWordOwner() { return wordOwner; }
    public void setWordOwner(User wordOwner) { this.wordOwner = wordOwner; }
    public String getWordType() { return wordType; }
    public void setWordType(String wordType) { this.wordType = wordType; }
    public int getWordRound() { return wordRound; }
    public void setWordRound(int wordRound) { this.wordRound = wordRound; }
    public Instant getCreatedAt() { return createdAt; }
}
