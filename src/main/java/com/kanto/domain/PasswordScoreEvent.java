package com.kanto.domain;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "password_score_events")
public class PasswordScoreEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "match_id", nullable = false)
    private PasswordMatch match;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "turn_id", nullable = false)
    private PasswordTurn turn;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "word_id", nullable = false)
    private PasswordCardWord word;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "team_id", nullable = false)
    private PasswordTeam team;

    @Enumerated(EnumType.STRING)
    @Column(name = "event_type", nullable = false, length = 20)
    private PasswordScoreEventType eventType;

    @Column(name = "points_delta", nullable = false)
    private int pointsDelta;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "actor_user_id", nullable = false)
    private User actor;

    @Column(name = "reverses_event_id")
    private Long reversesEventId;

    @Column(nullable = false)
    private boolean reversed = false;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reversed_by_user_id")
    private User reversedBy;

    @Column(name = "reversed_at")
    private Instant reversedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        this.createdAt = Instant.now();
    }

    public Long getId() { return id; }
    public PasswordMatch getMatch() { return match; }
    public void setMatch(PasswordMatch match) { this.match = match; }
    public PasswordTurn getTurn() { return turn; }
    public void setTurn(PasswordTurn turn) { this.turn = turn; }
    public PasswordCardWord getWord() { return word; }
    public void setWord(PasswordCardWord word) { this.word = word; }
    public PasswordTeam getTeam() { return team; }
    public void setTeam(PasswordTeam team) { this.team = team; }
    public PasswordScoreEventType getEventType() { return eventType; }
    public void setEventType(PasswordScoreEventType eventType) { this.eventType = eventType; }
    public int getPointsDelta() { return pointsDelta; }
    public void setPointsDelta(int pointsDelta) { this.pointsDelta = pointsDelta; }
    public User getActor() { return actor; }
    public void setActor(User actor) { this.actor = actor; }
    public Long getReversesEventId() { return reversesEventId; }
    public void setReversesEventId(Long reversesEventId) { this.reversesEventId = reversesEventId; }
    public boolean isReversed() { return reversed; }
    public void setReversed(boolean reversed) { this.reversed = reversed; }
    public User getReversedBy() { return reversedBy; }
    public void setReversedBy(User reversedBy) { this.reversedBy = reversedBy; }
    public Instant getReversedAt() { return reversedAt; }
    public void setReversedAt(Instant reversedAt) { this.reversedAt = reversedAt; }
    public Instant getCreatedAt() { return createdAt; }
}
