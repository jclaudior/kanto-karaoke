-- ============================================================================
-- KANTO — Script de Atualização (V4): Modo Karaokê + Modo Playlist (Jukebox)
-- Execute este script no Supabase -> SQL Editor -> New query -> Run
-- Seguro para rodar em bancos que já possuem as tabelas da V1/V2/V3.
-- ============================================================================

-- 1. Separar fila de Karaokê e fila de Playlist em queue_items
ALTER TABLE queue_items
    ADD COLUMN IF NOT EXISTS queue_type VARCHAR(20) NOT NULL DEFAULT 'KARAOKE';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ck_queue_items_type'
    ) THEN
        ALTER TABLE queue_items
            ADD CONSTRAINT ck_queue_items_type CHECK (queue_type IN ('KARAOKE', 'PLAYLIST'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_queue_items_group_type_status_pos
    ON queue_items (group_id, queue_type, status, position);

-- 2. Adicionar modo ativo e fallback automático de som ambiente em group_settings
ALTER TABLE group_settings
    ADD COLUMN IF NOT EXISTS active_mode VARCHAR(20) NOT NULL DEFAULT 'KARAOKE';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ck_group_settings_active_mode'
    ) THEN
        ALTER TABLE group_settings
            ADD CONSTRAINT ck_group_settings_active_mode CHECK (active_mode IN ('KARAOKE', 'PLAYLIST'));
    END IF;
END $$;

ALTER TABLE group_settings
    ADD COLUMN IF NOT EXISTS auto_play_playlist_when_karaoke_empty BOOLEAN NOT NULL DEFAULT TRUE;
