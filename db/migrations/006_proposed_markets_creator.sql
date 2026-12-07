-- Scope "My markets" to the wallet that drafted / published the row.
ALTER TABLE proposed_markets
  ADD COLUMN IF NOT EXISTS creator_wallet TEXT;

CREATE INDEX IF NOT EXISTS proposed_markets_creator_idx
  ON proposed_markets (creator_wallet, created_at DESC)
  WHERE creator_wallet IS NOT NULL;
