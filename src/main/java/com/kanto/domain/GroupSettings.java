package com.kanto.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "group_settings")
public class GroupSettings {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "group_id", nullable = false, unique = true)
    private KaraokeGroup group;

    @Column(name = "max_pending_songs_per_user", nullable = false)
    private int maxPendingSongsPerUser = 0;

    @Column(name = "allow_duplicate_songs", nullable = false)
    private boolean allowDuplicateSongs = false;

    @Column(name = "allow_participant_reorder", nullable = false)
    private boolean allowParticipantReorder = true;

    @Column(name = "song_transition_seconds", nullable = false)
    private int songTransitionSeconds = 10;

    @Enumerated(EnumType.STRING)
    @Column(name = "active_mode", nullable = false, length = 20)
    private QueueMode activeMode = QueueMode.KARAOKE;

    @Column(name = "auto_play_playlist_when_karaoke_empty", nullable = false)
    private boolean autoPlayPlaylistWhenKaraokeEmpty = true;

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

    public int getMaxPendingSongsPerUser() { return maxPendingSongsPerUser; }
    public void setMaxPendingSongsPerUser(int maxPendingSongsPerUser) { this.maxPendingSongsPerUser = maxPendingSongsPerUser; }

    public boolean isAllowDuplicateSongs() { return allowDuplicateSongs; }
    public void setAllowDuplicateSongs(boolean allowDuplicateSongs) { this.allowDuplicateSongs = allowDuplicateSongs; }

    public boolean isAllowParticipantReorder() { return allowParticipantReorder; }
    public void setAllowParticipantReorder(boolean allowParticipantReorder) { this.allowParticipantReorder = allowParticipantReorder; }

    public int getSongTransitionSeconds() { return songTransitionSeconds; }
    public void setSongTransitionSeconds(int songTransitionSeconds) { this.songTransitionSeconds = songTransitionSeconds; }

    public QueueMode getActiveMode() { return activeMode; }
    public void setActiveMode(QueueMode activeMode) { this.activeMode = activeMode; }

    public boolean isAutoPlayPlaylistWhenKaraokeEmpty() { return autoPlayPlaylistWhenKaraokeEmpty; }
    public void setAutoPlayPlaylistWhenKaraokeEmpty(boolean autoPlayPlaylistWhenKaraokeEmpty) {
        this.autoPlayPlaylistWhenKaraokeEmpty = autoPlayPlaylistWhenKaraokeEmpty;
    }

    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
