package com.kanto.domain;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(
        name = "group_game_rooms",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_group_game_rooms_group_provider", columnNames = {"group_id", "game_provider"})
        }
)
public class GroupGameRoom {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "group_id", nullable = false)
    private KaraokeGroup group;

    @Enumerated(EnumType.STRING)
    @Column(name = "game_provider", nullable = false, length = 40)
    private GameProvider gameProvider;

    @Column(name = "room_name", nullable = false, length = 120)
    private String roomName;

    @Column(name = "room_url", nullable = false, length = 500)
    private String roomUrl;

    @Column(name = "room_code", length = 64)
    private String roomCode;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "created_by", nullable = false)
    private User createdBy;

    @Column(nullable = false)
    private boolean active = true;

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
    public KaraokeGroup getGroup() { return group; }
    public void setGroup(KaraokeGroup group) { this.group = group; }
    public GameProvider getGameProvider() { return gameProvider; }
    public void setGameProvider(GameProvider gameProvider) { this.gameProvider = gameProvider; }
    public String getRoomName() { return roomName; }
    public void setRoomName(String roomName) { this.roomName = roomName; }
    public String getRoomUrl() { return roomUrl; }
    public void setRoomUrl(String roomUrl) { this.roomUrl = roomUrl; }
    public String getRoomCode() { return roomCode; }
    public void setRoomCode(String roomCode) { this.roomCode = roomCode; }
    public User getCreatedBy() { return createdBy; }
    public void setCreatedBy(User createdBy) { this.createdBy = createdBy; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
