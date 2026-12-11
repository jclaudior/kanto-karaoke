package com.kanto.impostor.domain;

import com.kanto.domain.User;
import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "impostor_events")
public class ImpostorEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "game_id", nullable = false)
    private ImpostorGame game;

    @Column(name = "event_type", nullable = false, length = 40)
    private String eventType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "actor_user_id")
    private User actor;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "equipment_id")
    private ImpostorEquipment equipment;

    @Column(name = "public_summary", nullable = false, length = 400)
    private String publicSummary;

    @Column(name = "admin_details", length = 800)
    private String adminDetails;

    @Column(name = "public_visible", nullable = false)
    private boolean publicVisible = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public ImpostorGame getGame() { return game; }
    public void setGame(ImpostorGame game) { this.game = game; }
    public String getEventType() { return eventType; }
    public void setEventType(String eventType) { this.eventType = eventType; }
    public User getActor() { return actor; }
    public void setActor(User actor) { this.actor = actor; }
    public ImpostorEquipment getEquipment() { return equipment; }
    public void setEquipment(ImpostorEquipment equipment) { this.equipment = equipment; }
    public String getPublicSummary() { return publicSummary; }
    public void setPublicSummary(String publicSummary) { this.publicSummary = publicSummary; }
    public String getAdminDetails() { return adminDetails; }
    public void setAdminDetails(String adminDetails) { this.adminDetails = adminDetails; }
    public boolean isPublicVisible() { return publicVisible; }
    public void setPublicVisible(boolean publicVisible) { this.publicVisible = publicVisible; }
    public Instant getCreatedAt() { return createdAt; }
}
