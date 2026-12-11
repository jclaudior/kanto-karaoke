package com.kanto.impostor.domain;

import com.kanto.domain.User;
import com.kanto.impostor.domain.ImpostorEnums.ImpostorEquipmentStatus;
import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "impostor_game_equipments")
public class ImpostorGameEquipment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "game_id", nullable = false)
    private ImpostorGame game;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "equipment_id", nullable = false)
    private ImpostorEquipment equipment;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ImpostorEquipmentStatus status = ImpostorEquipmentStatus.OPERACIONAL;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sabotaged_by_user_id")
    private User sabotagedBy;

    @Column(name = "sabotage_scheduled_at")
    private Instant sabotageScheduledAt;

    @Column(name = "sabotage_activates_at")
    private Instant sabotageActivatesAt;

    @Column(name = "sabotaged_at")
    private Instant sabotagedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "repairing_by_user_id")
    private User repairingBy;

    @Column(name = "repair_started_at")
    private Instant repairStartedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        this.updatedAt = Instant.now();
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() { return id; }
    public ImpostorGame getGame() { return game; }
    public void setGame(ImpostorGame game) { this.game = game; }
    public ImpostorEquipment getEquipment() { return equipment; }
    public void setEquipment(ImpostorEquipment equipment) { this.equipment = equipment; }
    public ImpostorEquipmentStatus getStatus() { return status; }
    public void setStatus(ImpostorEquipmentStatus status) { this.status = status; }
    public User getSabotagedBy() { return sabotagedBy; }
    public void setSabotagedBy(User sabotagedBy) { this.sabotagedBy = sabotagedBy; }
    public Instant getSabotageScheduledAt() { return sabotageScheduledAt; }
    public void setSabotageScheduledAt(Instant sabotageScheduledAt) { this.sabotageScheduledAt = sabotageScheduledAt; }
    public Instant getSabotageActivatesAt() { return sabotageActivatesAt; }
    public void setSabotageActivatesAt(Instant sabotageActivatesAt) { this.sabotageActivatesAt = sabotageActivatesAt; }
    public Instant getSabotagedAt() { return sabotagedAt; }
    public void setSabotagedAt(Instant sabotagedAt) { this.sabotagedAt = sabotagedAt; }
    public User getRepairingBy() { return repairingBy; }
    public void setRepairingBy(User repairingBy) { this.repairingBy = repairingBy; }
    public Instant getRepairStartedAt() { return repairStartedAt; }
    public void setRepairStartedAt(Instant repairStartedAt) { this.repairStartedAt = repairStartedAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
