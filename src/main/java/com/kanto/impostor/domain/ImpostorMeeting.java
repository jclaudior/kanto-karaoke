package com.kanto.impostor.domain;

import com.kanto.domain.User;
import com.kanto.impostor.domain.ImpostorEnums.ImpostorMeetingStatus;
import com.kanto.impostor.domain.ImpostorEnums.ImpostorRole;
import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "impostor_meetings")
public class ImpostorMeeting {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "game_id", nullable = false)
    private ImpostorGame game;

    @Column(name = "meeting_number", nullable = false)
    private int meetingNumber;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "triggered_by_elimination_id")
    private ImpostorElimination triggeredByElimination;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ImpostorMeetingStatus status = ImpostorMeetingStatus.DISCUSSAO;

    @Column(name = "discussion_ends_at")
    private Instant discussionEndsAt;

    @Column(name = "voting_ends_at")
    private Instant votingEndsAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "ejected_user_id")
    private User ejectedUser;

    @Enumerated(EnumType.STRING)
    @Column(name = "ejected_role", length = 20)
    private ImpostorRole ejectedRole;

    @Column(name = "was_tie", nullable = false)
    private boolean wasTie = false;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public ImpostorGame getGame() { return game; }
    public void setGame(ImpostorGame game) { this.game = game; }
    public int getMeetingNumber() { return meetingNumber; }
    public void setMeetingNumber(int meetingNumber) { this.meetingNumber = meetingNumber; }
    public ImpostorElimination getTriggeredByElimination() { return triggeredByElimination; }
    public void setTriggeredByElimination(ImpostorElimination triggeredByElimination) { this.triggeredByElimination = triggeredByElimination; }
    public ImpostorMeetingStatus getStatus() { return status; }
    public void setStatus(ImpostorMeetingStatus status) { this.status = status; }
    public Instant getDiscussionEndsAt() { return discussionEndsAt; }
    public void setDiscussionEndsAt(Instant discussionEndsAt) { this.discussionEndsAt = discussionEndsAt; }
    public Instant getVotingEndsAt() { return votingEndsAt; }
    public void setVotingEndsAt(Instant votingEndsAt) { this.votingEndsAt = votingEndsAt; }
    public User getEjectedUser() { return ejectedUser; }
    public void setEjectedUser(User ejectedUser) { this.ejectedUser = ejectedUser; }
    public ImpostorRole getEjectedRole() { return ejectedRole; }
    public void setEjectedRole(ImpostorRole ejectedRole) { this.ejectedRole = ejectedRole; }
    public boolean isWasTie() { return wasTie; }
    public void setWasTie(boolean wasTie) { this.wasTie = wasTie; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getCompletedAt() { return completedAt; }
    public void setCompletedAt(Instant completedAt) { this.completedAt = completedAt; }
}
