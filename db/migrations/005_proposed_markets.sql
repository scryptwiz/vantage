-- Markets drafted from Radar news gaps — venue-agnostic until you push later.
CREATE TABLE IF NOT EXISTS proposed_markets (
  id BIGSERIAL PRIMARY KEY,
  question TEXT NOT NULL,
  resolution_notes TEXT,
  source_news_id TEXT,
  source_headline TEXT,
  source_url TEXT,
  source_platform TEXT,
  target_venue TEXT NOT NULL DEFAULT 'unspecified'
    CHECK (target_venue IN (
      'unspecified', 'polymarket', 'jupiter', 'predict', 'kash', 'world'
    )),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'staged', 'launched')),
  end_at TIMESTAMPTZ,
  market_pda TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS proposed_markets_created_idx
  ON proposed_markets (created_at DESC);
