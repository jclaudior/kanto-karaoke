package com.kanto.impostor.domain;

import com.kanto.domain.KaraokeGroup;
import com.kanto.domain.User;
import com.kanto.impostor.domain.ImpostorEnums.ImpostorPrintStatus;
import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "impostor_print_jobs")
public class ImpostorPrintJob {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "group_id", nullable = false)
    private KaraokeGroup group;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "equipment_id", nullable = false)
    private ImpostorEquipment equipment;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "printer_model", length = 60)
    private String printerModel;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ImpostorPrintStatus status = ImpostorPrintStatus.PREPARED;

    @Column(name = "error_message", length = 500)
    private String errorMessage;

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
    public ImpostorEquipment getEquipment() { return equipment; }
    public void setEquipment(ImpostorEquipment equipment) { this.equipment = equipment; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public String getPrinterModel() { return printerModel; }
    public void setPrinterModel(String printerModel) { this.printerModel = printerModel; }
    public ImpostorPrintStatus getStatus() { return status; }
    public void setStatus(ImpostorPrintStatus status) { this.status = status; }
    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
