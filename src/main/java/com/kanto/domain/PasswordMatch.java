package com.kanto.domain;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "password_matches")
public class PasswordMatch {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "group_id", nullable = false)
    private KaraokeGroup group;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PasswordMatchStatus status = PasswordMatchStatus.IN_PROGRESS;

    @Column(name = "cards_per_team", nullable = false)
    private int cardsPerTeam = 3;

    @Column(name = "starting_team_number", nullable = false)
    private int startingTeamNumber = 1;

    @Column(name = "active_team_number", nullable = false)
    private int activeTeamNumber = 1;

    @Column(name = "current_turn_number", nullable = false)
    private int currentTurnNumber = 0;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "created_by", nullable = false)
    private User createdBy;

    @Column(name = "winner_team_id")
    private Long winnerTeamId;

    @Column(name = "is_tie", nullable = false)
    private boolean tie = false;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "finished_at")
    private Instant finishedAt;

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
    public KaraokeGroup getGroup() { return group; }
    public void setGroup(KaraokeGroup group) { this.group = group; }
    public PasswordMatchStatus getStatus() { return status; }
    public void setStatus(PasswordMatchStatus status) { this.status = status; }
    public int getCardsPerTeam() { return cardsPerTeam; }
    public void setCardsPerTeam(int cardsPerTeam) { this.cardsPerTeam = cardsPerTeam; }
    public int getStartingTeamNumber() { return startingTeamNumber; }
    public void setStartingTeamNumber(int startingTeamNumber) { this.startingTeamNumber = startingTeamNumber; }
    public int getActiveTeamNumber() { return activeTeamNumber; }
    public void setActiveTeamNumber(int activeTeamNumber) { this.activeTeamNumber = activeTeamNumber; }
    public int getCurrentTurnNumber() { return currentTurnNumber; }
    public void setCurrentTurnNumber(int currentTurnNumber) { this.currentTurnNumber = currentTurnNumber; }
    public User getCreatedBy() { return createdBy; }
    public void setCreatedBy(User createdBy) { this.createdBy = createdBy; }
    public Long getWinnerTeamId() { return winnerTeamId; }
    public void setWinnerTeamId(Long winnerTeamId) { this.winnerTeamId = winnerTeamId; }
    public boolean isTie() { return tie; }
    public void setTie(boolean tie) { this.tie = tie; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Instant getFinishedAt() { return finishedAt; }
    public void setFinishedAt(Instant finishedAt) { this.finishedAt = finishedAt; }
}
