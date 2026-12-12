-- 001-initial-schema.sql
-- Players and sessions tables

CREATE TABLE IF NOT EXISTS players (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255),
  password_hash VARCHAR(255) NOT NULL,
  btc_balance_sats BIGINT NOT NULL DEFAULT 0,
  usdt_balance NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id SERIAL PRIMARY KEY,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  token VARCHAR(255) NOT NULL UNIQUE,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_player_id ON sessions(player_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token);

-- Transactions table for deposits/withdrawals
CREATE TABLE IF NOT EXISTS transactions (
  id SERIAL PRIMARY KEY,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  currency VARCHAR(10) NOT NULL, -- 'BTC' or 'USDT'
  amount NUMERIC(20,8) NOT NULL,
  type VARCHAR(20) NOT NULL, -- 'deposit' or 'withdrawal'
  status VARCHAR(20) NOT NULL DEFAULT 'pending', -- 'pending', 'completed', 'failed'
  fee NUMERIC(20,8) DEFAULT 0,
  btcpay_invoice_id VARCHAR(255),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_player_id ON transactions(player_id);
CREATE INDEX IF NOT EXISTS idx_transactions_btcpay_invoice_id ON transactions(btcpay_invoice_id);