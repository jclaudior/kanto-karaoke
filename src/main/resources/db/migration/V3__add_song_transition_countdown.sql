-- Add configurable preparation countdown (in seconds) between songs on TV
ALTER TABLE group_settings ADD COLUMN song_transition_seconds INTEGER NOT NULL DEFAULT 10;
ALTER TABLE group_settings ADD CONSTRAINT ck_song_transition_seconds CHECK (song_transition_seconds >= 0 AND song_transition_seconds <= 60);
