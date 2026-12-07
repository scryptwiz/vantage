-- Solana layer: AI verdicts committed onchain, and Polymarket markets mirrored onto pm-AMM devnet.
CREATE TABLE IF NOT EXISTS verdict_records (
  id BIGSERIAL PRIMARY KEY,
  condition_id TEXT NOT NULL,
  event_slug TEXT,
  headline TEXT NOT NULL,
  stance TEXT NOT NULL CHECK (stance IN ('lean_yes', 'lean_no', 'stay_away')),
  confidence REAL NOT NULL,
  yes_price REAL,
  evidence_json JSONB NOT NULL,
  evidence_hash TEXT NOT NULL,
  ledger_mode TEXT NOT NULL CHECK (ledger_mode IN ('program', 'memo')),
  pda TEXT,
  onchain_index INTEGER,
  signature TEXT NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  outcome TEXT CHECK (outcome IN ('yes', 'no')),
  correct BOOLEAN,
  brier REAL,
  resolve_signature TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS verdict_records_condition_idx
  ON verdict_records (condition_id, created_at DESC);

CREATE INDEX IF NOT EXISTS verdict_records_unresolved_idx
  ON verdict_records (resolved) WHERE resolved = FALSE;

CREATE TABLE IF NOT EXISTS mirrored_markets (
  id BIGSERIAL PRIMARY KEY,
  condition_id TEXT NOT NULL UNIQUE,
  event_slug TEXT,
  headline TEXT NOT NULL,
  market_pda TEXT NOT NULL,
  market_id BIGINT,
  initial_price_bps INTEGER NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  signature TEXT NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  outcome TEXT CHECK (outcome IN ('yes', 'no')),
  resolve_signature TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
