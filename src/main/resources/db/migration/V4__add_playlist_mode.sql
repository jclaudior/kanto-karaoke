-- Add collaborative Playlist mode alongside Karaoke mode and auto-fallback setting
ALTER TABLE queue_items ADD COLUMN queue_type VARCHAR(20) NOT NULL DEFAULT 'KARAOKE';
ALTER TABLE queue_items ADD CONSTRAINT ck_queue_items_type CHECK (queue_type IN ('KARAOKE', 'PLAYLIST'));
CREATE INDEX idx_queue_items_group_type_status_pos ON queue_items (group_id, queue_type, status, position);

ALTER TABLE group_settings ADD COLUMN active_mode VARCHAR(20) NOT NULL DEFAULT 'KARAOKE';
ALTER TABLE group_settings ADD CONSTRAINT ck_group_settings_active_mode CHECK (active_mode IN ('KARAOKE', 'PLAYLIST'));
ALTER TABLE group_settings ADD COLUMN auto_play_playlist_when_karaoke_empty BOOLEAN NOT NULL DEFAULT TRUE;
