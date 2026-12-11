package com.kanto.domain;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "password_turns")
public class PasswordTurn {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "match_id", nullable = false)
    private PasswordMatch match;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "team_id", nullable = false)
    private PasswordTeam team;

    @Column(name = "turn_number", nullable = false)
    private int turnNumber;

    @Column(name = "card_catalog_index", nullable = false)
    private int cardCatalogIndex;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "clue_giver_user_id", nullable = false)
    private User clueGiver;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "guesser_user_id", nullable = false)
    private User guesser;

    @Column(name = "clue_giver_ready", nullable = false)
    private boolean clueGiverReady = false;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PasswordTurnStatus status = PasswordTurnStatus.AWAITING_READY;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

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
    public PasswordTeam getTeam() { return team; }
    public void setTeam(PasswordTeam team) { this.team = team; }
    public int getTurnNumber() { return turnNumber; }
    public void setTurnNumber(int turnNumber) { this.turnNumber = turnNumber; }
    public int getCardCatalogIndex() { return cardCatalogIndex; }
    public void setCardCatalogIndex(int cardCatalogIndex) { this.cardCatalogIndex = cardCatalogIndex; }
    public User getClueGiver() { return clueGiver; }
    public void setClueGiver(User clueGiver) { this.clueGiver = clueGiver; }
    public User getGuesser() { return guesser; }
    public void setGuesser(User guesser) { this.guesser = guesser; }
    public boolean isClueGiverReady() { return clueGiverReady; }
    public void setClueGiverReady(boolean clueGiverReady) { this.clueGiverReady = clueGiverReady; }
    public PasswordTurnStatus getStatus() { return status; }
    public void setStatus(PasswordTurnStatus status) { this.status = status; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getStartedAt() { return startedAt; }
    public void setStartedAt(Instant startedAt) { this.startedAt = startedAt; }
    public Instant getCompletedAt() { return completedAt; }
    public void setCompletedAt(Instant completedAt) { this.completedAt = completedAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
