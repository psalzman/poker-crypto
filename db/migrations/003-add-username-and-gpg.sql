-- 003-add-username-and-gpg.sql
-- Add username and gpg_public_key columns to players table

ALTER TABLE players ADD COLUMN IF NOT EXISTS username VARCHAR(255) UNIQUE;
ALTER TABLE players ADD COLUMN IF NOT EXISTS gpg_public_key TEXT;

-- Make username NOT NULL for new players (but allow existing players to have null)
-- In practice, all new signups will have a username
CREATE INDEX IF NOT EXISTS idx_players_username ON players(username);