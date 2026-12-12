-- 002-hand-history.sql
-- Hand history with provably-fair verification data (Task 10).
-- One row per player per hand: the seeds + deck order let any player
-- recompute the HMAC shuffle and confirm the deck they played with.

CREATE TABLE IF NOT EXISTS hand_history (
  id SERIAL PRIMARY KEY,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  table_id VARCHAR(255) NOT NULL,
  hand_number INTEGER NOT NULL,
  server_seed_hash VARCHAR(64) NOT NULL,  -- sha256 of server_seed, committed at hand start
  server_seed VARCHAR(255) NOT NULL,      -- revealed at hand end for verification
  client_seed VARCHAR(255),               -- player-provided entropy (optional)
  nonce INTEGER NOT NULL,                 -- increments per hand; seeds the HMAC
  deck_order JSONB NOT NULL,              -- full 52-card order after HMAC shuffle
  community_cards JSONB NOT NULL,         -- final 5 community cards
  pots JSONB NOT NULL,                    -- main pot + side pots (amounts)
  winners JSONB NOT NULL,                 -- engine seat ids of winners
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hand_history_player_id ON hand_history(player_id);
CREATE INDEX IF NOT EXISTS idx_hand_history_table_id ON hand_history(table_id);
CREATE INDEX IF NOT EXISTS idx_hand_history_player_created ON hand_history(player_id, created_at DESC);