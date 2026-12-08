-- Allow 0 (unlimited) pending songs per participant and set it as default
ALTER TABLE group_settings DROP CONSTRAINT ck_max_pending_songs;
ALTER TABLE group_settings ADD CONSTRAINT ck_max_pending_songs CHECK (max_pending_songs_per_user >= 0 AND max_pending_songs_per_user <= 50);
ALTER TABLE group_settings ALTER COLUMN max_pending_songs_per_user SET DEFAULT 0;
UPDATE group_settings SET max_pending_songs_per_user = 0;
