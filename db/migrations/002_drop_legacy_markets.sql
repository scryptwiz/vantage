-- Remove catalogue/trade tables and leftover market rows from earlier demos.
DROP TABLE IF EXISTS market_news_impacts CASCADE;
DROP TABLE IF EXISTS market_trades CASCADE;
DELETE FROM unified_events WHERE source_type IS DISTINCT FROM 'news';
