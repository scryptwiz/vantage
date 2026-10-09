-- Neon stores news only. Markets/trades are live from Polymarket.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS unified_events (
  id UUID PRIMARY KEY,
  source_type TEXT NOT NULL CHECK (source_type IN ('news')),
  source_platform TEXT NOT NULL,
  headline TEXT NOT NULL,
  summary TEXT NOT NULL,
  body_text TEXT,
  published_at TIMESTAMPTZ NOT NULL,
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sector TEXT[] NOT NULL DEFAULT '{}',
  entities TEXT[] NOT NULL DEFAULT '{}',
  geo_tags TEXT[] NOT NULL DEFAULT '{}',
  keywords TEXT[] NOT NULL DEFAULT '{}',
  market_meta JSONB,
  news_meta JSONB,
  content_hash TEXT NOT NULL,
  embedding vector(768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS unified_events_content_hash_uidx
  ON unified_events (content_hash);

CREATE INDEX IF NOT EXISTS unified_events_source_platform_idx
  ON unified_events (source_platform);

CREATE INDEX IF NOT EXISTS unified_events_published_at_idx
  ON unified_events (published_at DESC);

CREATE INDEX IF NOT EXISTS unified_events_embedding_hnsw_idx
  ON unified_events
  USING hnsw (embedding vector_cosine_ops)
  WHERE embedding IS NOT NULL;
