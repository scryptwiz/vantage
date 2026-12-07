export type UnifiedSourceType = "news" | "market_contract" | "resolution";

export interface MarketMeta {
  venue: string;
  contract_id: string;
  clob_token_ids?: string[];
  slug?: string;
  event_id?: string;
  event_slug?: string;
  event_title?: string;
  group_item_title?: string;
  /** Market open / create time from the venue (Gamma createdAt). */
  start_date?: string;
  resolution_date?: string;
  resolution_source?: string;
  yes_price: number;
  no_price: number;
  volume_24h: number;
  volume_1wk?: number;
  /** Absolute YES price change over the last hour / day (0–1 scale). */
  one_hour_change?: number;
  one_day_change?: number;
  liquidity: number;
  spread: number;
  maker_fee?: number;
  taker_fee?: number;
  resolution_conditions: string;
  /** Polymarket closed / inactive — no live trade or analyze. */
  closed?: boolean;
}

export interface NewsMeta {
  url: string;
  image_url?: string;
  author?: string;
}

export interface UnifiedEvent {
  id: string;
  source_type: UnifiedSourceType;
  source_platform: string;
  headline: string;
  summary: string;
  body_text?: string;
  published_at: string;
  ingested_at: string;
  sector: string[];
  entities: string[];
  geo_tags: string[];
  keywords: string[];
  market_meta?: MarketMeta;
  news_meta?: NewsMeta;
  content_hash: string;
}
