package com.kanto.domain;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "password_teams")
public class PasswordTeam {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "match_id", nullable = false)
    private PasswordMatch match;

    @Column(name = "team_number", nullable = false)
    private int teamNumber;

    @Column(nullable = false, length = 80)
    private String name;

    @Column(nullable = false)
    private int score = 0;

    @Column(name = "cards_completed", nullable = false)
    private int cardsCompleted = 0;

    @Column(name = "next_clue_giver_index", nullable = false)
    private int nextClueGiverIndex = 0;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public PasswordMatch getMatch() { return match; }
    public void setMatch(PasswordMatch match) { this.match = match; }
    public int getTeamNumber() { return teamNumber; }
    public void setTeamNumber(int teamNumber) { this.teamNumber = teamNumber; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public int getScore() { return score; }
    public void setScore(int score) { this.score = score; }
    public int getCardsCompleted() { return cardsCompleted; }
    public void setCardsCompleted(int cardsCompleted) { this.cardsCompleted = cardsCompleted; }
    public int getNextClueGiverIndex() { return nextClueGiverIndex; }
    public void setNextClueGiverIndex(int nextClueGiverIndex) { this.nextClueGiverIndex = nextClueGiverIndex; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
