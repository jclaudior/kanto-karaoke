package com.kanto.impostor.domain;

import com.kanto.domain.User;
import com.kanto.impostor.domain.ImpostorEnums.ImpostorEliminationCause;
import com.kanto.impostor.domain.ImpostorEnums.ImpostorRole;
import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "impostor_game_players")
public class ImpostorGamePlayer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "game_id", nullable = false)
    private ImpostorGame game;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private ImpostorRole role;

    @Column(nullable = false)
    private boolean alive = true;

    @Column(name = "eliminated_at")
    private Instant eliminatedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "elimination_cause", length = 30)
    private ImpostorEliminationCause eliminationCause;

    @Column(name = "joined_at", nullable = false, updatable = false)
    private Instant joinedAt;

    @PrePersist
    void onCreate() {
        this.joinedAt = Instant.now();
    }

    public Long getId() { return id; }
    public ImpostorGame getGame() { return game; }
    public void setGame(ImpostorGame game) { this.game = game; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public ImpostorRole getRole() { return role; }
    public void setRole(ImpostorRole role) { this.role = role; }
    public boolean isAlive() { return alive; }
    public void setAlive(boolean alive) { this.alive = alive; }
    public Instant getEliminatedAt() { return eliminatedAt; }
    public void setEliminatedAt(Instant eliminatedAt) { this.eliminatedAt = eliminatedAt; }
    public ImpostorEliminationCause getEliminationCause() { return eliminationCause; }
    public void setEliminationCause(ImpostorEliminationCause eliminationCause) { this.eliminationCause = eliminationCause; }
    public Instant getJoinedAt() { return joinedAt; }
}
