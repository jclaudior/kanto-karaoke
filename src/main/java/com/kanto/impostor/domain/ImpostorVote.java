package com.kanto.impostor.domain;

import com.kanto.domain.User;
import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "impostor_votes")
public class ImpostorVote {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "meeting_id", nullable = false)
    private ImpostorMeeting meeting;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "voter_user_id", nullable = false)
    private User voter;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "target_user_id")
    private User target; // null = skip vote

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public ImpostorMeeting getMeeting() { return meeting; }
    public void setMeeting(ImpostorMeeting meeting) { this.meeting = meeting; }
    public User getVoter() { return voter; }
    public void setVoter(User voter) { this.voter = voter; }
    public User getTarget() { return target; }
    public void setTarget(User target) { this.target = target; }
    public Instant getCreatedAt() { return createdAt; }
}
