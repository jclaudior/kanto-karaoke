package com.kanto.impostor.domain;

import com.kanto.domain.KaraokeGroup;
import com.kanto.domain.User;
import com.kanto.impostor.domain.ImpostorEnums.*;
import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "impostor_games")
public class ImpostorGame {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "group_id", nullable = false)
    private KaraokeGroup group;

    @Column(nullable = false, length = 120)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ImpostorGameStatus status = ImpostorGameStatus.LOBBY;

    @Column(name = "impostor_count", nullable = false)
    private int impostorCount = 1;

    @Column(name = "max_infected_words", nullable = false)
    private int maxInfectedWords = 1;

    @Column(name = "discussion_seconds", nullable = false)
    private int discussionSeconds = 60;

    @Column(name = "voting_seconds", nullable = false)
    private int votingSeconds = 45;

    @Column(name = "elimination_announce_seconds", nullable = false)
    private int eliminationAnnounceSeconds = 10;

    @Column(name = "sabotage_min_delay_seconds", nullable = false)
    private int sabotageMinDelaySeconds = 120;

    @Column(name = "sabotage_max_delay_seconds", nullable = false)
    private int sabotageMaxDelaySeconds = 300;

    @Column(name = "allow_self_vote", nullable = false)
    private boolean allowSelfVote = false;

    @Enumerated(EnumType.STRING)
    @Column(name = "tie_breaker_rule", nullable = false, length = 30)
    private ImpostorTieRule tieBreakerRule = ImpostorTieRule.NO_EJECTION;

    @Column(name = "word_round", nullable = false)
    private int wordRound = 1;

    @Column(name = "phase_ends_at")
    private Instant phaseEndsAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "winner_team", length = 20)
    private ImpostorWinnerTeam winnerTeam;

    @Column(name = "winner_reason", length = 300)
    private String winnerReason;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "created_by", nullable = false)
    private User createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "finished_at")
    private Instant finishedAt;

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
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public ImpostorGameStatus getStatus() { return status; }
    public void setStatus(ImpostorGameStatus status) { this.status = status; }
    public int getImpostorCount() { return impostorCount; }
    public void setImpostorCount(int impostorCount) { this.impostorCount = impostorCount; }
    public int getMaxInfectedWords() { return maxInfectedWords; }
    public void setMaxInfectedWords(int maxInfectedWords) { this.maxInfectedWords = maxInfectedWords; }
    public int getDiscussionSeconds() { return discussionSeconds; }
    public void setDiscussionSeconds(int discussionSeconds) { this.discussionSeconds = discussionSeconds; }
    public int getVotingSeconds() { return votingSeconds; }
    public void setVotingSeconds(int votingSeconds) { this.votingSeconds = votingSeconds; }
    public int getEliminationAnnounceSeconds() { return eliminationAnnounceSeconds; }
    public void setEliminationAnnounceSeconds(int eliminationAnnounceSeconds) { this.eliminationAnnounceSeconds = eliminationAnnounceSeconds; }
    public int getSabotageMinDelaySeconds() { return sabotageMinDelaySeconds; }
    public void setSabotageMinDelaySeconds(int sabotageMinDelaySeconds) { this.sabotageMinDelaySeconds = sabotageMinDelaySeconds; }
    public int getSabotageMaxDelaySeconds() { return sabotageMaxDelaySeconds; }
    public void setSabotageMaxDelaySeconds(int sabotageMaxDelaySeconds) { this.sabotageMaxDelaySeconds = sabotageMaxDelaySeconds; }
    public boolean isAllowSelfVote() { return allowSelfVote; }
    public void setAllowSelfVote(boolean allowSelfVote) { this.allowSelfVote = allowSelfVote; }
    public ImpostorTieRule getTieBreakerRule() { return tieBreakerRule; }
    public void setTieBreakerRule(ImpostorTieRule tieBreakerRule) { this.tieBreakerRule = tieBreakerRule; }
    public int getWordRound() { return wordRound; }
    public void setWordRound(int wordRound) { this.wordRound = wordRound; }
    public Instant getPhaseEndsAt() { return phaseEndsAt; }
    public void setPhaseEndsAt(Instant phaseEndsAt) { this.phaseEndsAt = phaseEndsAt; }
    public ImpostorWinnerTeam getWinnerTeam() { return winnerTeam; }
    public void setWinnerTeam(ImpostorWinnerTeam winnerTeam) { this.winnerTeam = winnerTeam; }
    public String getWinnerReason() { return winnerReason; }
    public void setWinnerReason(String winnerReason) { this.winnerReason = winnerReason; }
    public User getCreatedBy() { return createdBy; }
    public void setCreatedBy(User createdBy) { this.createdBy = createdBy; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getStartedAt() { return startedAt; }
    public void setStartedAt(Instant startedAt) { this.startedAt = startedAt; }
    public Instant getFinishedAt() { return finishedAt; }
    public void setFinishedAt(Instant finishedAt) { this.finishedAt = finishedAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
