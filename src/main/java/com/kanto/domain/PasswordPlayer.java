package com.kanto.domain;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "password_players")
public class PasswordPlayer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "match_id", nullable = false)
    private PasswordMatch match;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "team_id", nullable = false)
    private PasswordTeam team;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "player_order", nullable = false)
    private int playerOrder;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public PasswordMatch getMatch() { return match; }
    public void setMatch(PasswordMatch match) { this.match = match; }
    public PasswordTeam getTeam() { return team; }
    public void setTeam(PasswordTeam team) { this.team = team; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public int getPlayerOrder() { return playerOrder; }
    public void setPlayerOrder(int playerOrder) { this.playerOrder = playerOrder; }
    public Instant getCreatedAt() { return createdAt; }
}
