import { coerceCategory, type MarketCategory } from "@/lib/classify-category";
import type { ImpactDirection } from "@/lib/impact-prompt";
import type { MarketMeta } from "@/types/unified-event";

export type LiveImpact = {
  direction: ImpactDirection;
  confidence: number;
  reason: string;
  trade_hint: string | null;
  similarity: number | null;
  news_id: string;
  news_headline: string;
  news_url: string | null;
  news_platform: string;
  created_at: string;
};

export type LiveMarketCase = {
  id: string;
  headline: string;
  summary: string;
  body_text: string | null;
  published_at: string;
  /** When the market opened / was created on the venue. */
  start_at: string | null;
  /** Scheduled end / resolution time when the venue provides one. */
  end_at: string | null;
  yes_price: number | null;
  no_price: number | null;
  venue: string | null;
  volume_24h: number | null;
  category: MarketCategory;
  contract_id: string | null;
  clob_token_ids: string[];
  event_id: string | null;
  event_title: string | null;
  event_slug: string | null;
  group_item_title: string | null;
  polymarket_url: string | null;
  /** Closed, inactive, or price-settled — hide analyze. */
  closed: boolean;
  impacts: LiveImpact[];
  one_hour_change?: number | null;
  one_day_change?: number | null;
  volume_1wk?: number | null;
  liquidity?: number | null;
};

export type MarketEventGroup = {
  event_id: string;
  event_title: string;
  event_slug: string | null;
  polymarket_url: string | null;
  category: MarketCategory;
  volume_24h: number | null;
  markets: LiveMarketCase[];
};

export function polymarketTradeUrl(meta: MarketMeta | null): string | null {
  const eventSlug = meta?.event_slug?.trim() || meta?.slug?.trim();
  const marketSlug = meta?.slug?.trim();
  if (!eventSlug && !marketSlug) return null;
  if (eventSlug && marketSlug && eventSlug !== marketSlug) {
    return `https://polymarket.com/event/${eventSlug}/${marketSlug}`;
  }
  const slug = eventSlug ?? marketSlug!;
  return `https://polymarket.com/event/${slug}`;
}

export function polymarketEventUrl(
  eventSlug: string | null | undefined
): string | null {
  const slug = eventSlug?.trim();
  if (!slug) return null;
  return `https://polymarket.com/event/${slug}`;
}

function categoryFromSector(sector: string[] | null | undefined): MarketCategory {
  return coerceCategory(sector?.[0]);
}

export function groupMarketsByEvent(
  markets: LiveMarketCase[]
): MarketEventGroup[] {
  const order: string[] = [];
  const map = new Map<string, MarketEventGroup>();

  for (const m of markets) {
    const key = m.event_id ?? m.id;
    let group = map.get(key);
    if (!group) {
      order.push(key);
      group = {
        event_id: key,
        event_title: m.event_title ?? m.headline,
        event_slug: m.event_slug,
        polymarket_url: polymarketEventUrl(m.event_slug) ?? m.polymarket_url,
        category: m.category,
        volume_24h: m.volume_24h,
        markets: [],
      };
      map.set(key, group);
    }
    group.markets.push(m);
    const vol = m.volume_24h ?? 0;
    if ((group.volume_24h ?? 0) < vol) group.volume_24h = vol;
  }

  return order.map((k) => map.get(k)!);
}

/** Detail case from Polymarket by condition id */
export async function getMarketCaseById(
  conditionId: string,
  opts?: { eventSlug?: string | null }
): Promise<LiveMarketCase | null> {
  const { fetchPolymarketMarketByConditionId } = await import(
    "@/lib/adapters/polymarket"
  );
  const event = await fetchPolymarketMarketByConditionId(conditionId, opts);
  if (!event?.market_meta?.contract_id) return null;

  const meta = event.market_meta;
  const yes = meta.yes_price ?? null;
  const no = meta.no_price ?? null;
  const settled =
    yes != null &&
    no != null &&
    ((yes >= 0.98 && no <= 0.02) || (no >= 0.98 && yes <= 0.02));

  const startAt = meta.start_date ?? event.published_at ?? null;
  const endAt = meta.resolution_date ?? null;

  return {
    id: meta.contract_id,
    headline: event.headline,
    summary: event.summary,
    body_text: event.body_text ?? null,
    published_at: event.published_at,
    start_at: startAt,
    end_at: endAt,
    yes_price: yes,
    no_price: no,
    venue: meta.venue ?? null,
    volume_24h: meta.volume_24h ?? null,
    category: categoryFromSector(event.sector),
    contract_id: meta.contract_id,
    clob_token_ids: meta.clob_token_ids ?? [],
    event_id: meta.event_id ?? null,
    event_title: meta.event_title ?? null,
    event_slug: meta.event_slug ?? null,
    group_item_title: meta.group_item_title ?? null,
    polymarket_url: polymarketTradeUrl(meta),
    closed: Boolean(meta.closed) || settled,
    impacts: [],
    one_hour_change: meta.one_hour_change ?? null,
    one_day_change: meta.one_day_change ?? null,
    volume_1wk: meta.volume_1wk ?? null,
    liquidity: meta.liquidity ?? null,
  };
}
