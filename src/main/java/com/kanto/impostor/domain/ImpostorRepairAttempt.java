package com.kanto.impostor.domain;

import com.kanto.domain.User;
import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "impostor_repair_attempts")
public class ImpostorRepairAttempt {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "game_id", nullable = false)
    private ImpostorGame game;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "game_equipment_id", nullable = false)
    private ImpostorGameEquipment gameEquipment;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "chosen_word_id", nullable = false)
    private ImpostorSecretWord chosenWord;

    @Column(name = "operation_id", nullable = false, unique = true, length = 64)
    private String operationId;

    @Column(nullable = false, length = 30)
    private String outcome;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public ImpostorGame getGame() { return game; }
    public void setGame(ImpostorGame game) { this.game = game; }
    public ImpostorGameEquipment getGameEquipment() { return gameEquipment; }
    public void setGameEquipment(ImpostorGameEquipment gameEquipment) { this.gameEquipment = gameEquipment; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public ImpostorSecretWord getChosenWord() { return chosenWord; }
    public void setChosenWord(ImpostorSecretWord chosenWord) { this.chosenWord = chosenWord; }
    public String getOperationId() { return operationId; }
    public void setOperationId(String operationId) { this.operationId = operationId; }
    public String getOutcome() { return outcome; }
    public void setOutcome(String outcome) { this.outcome = outcome; }
    public Instant getCreatedAt() { return createdAt; }
}
