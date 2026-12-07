-- pm-AMM market ids are random u64 values that overflow BIGINT.
ALTER TABLE mirrored_markets ALTER COLUMN market_id TYPE TEXT USING market_id::text;
