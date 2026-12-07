import { unstable_cache } from "next/cache";
import { fetchPolymarketEventPage } from "@/lib/adapters/polymarket";
import { categoryTagSlug, type MarketCategory } from "@/lib/classify-category";
import {
  polymarketEventUrl,
  polymarketTradeUrl,
  type LiveMarketCase,
  type MarketEventGroup,
} from "@/lib/intel-live";
import type { UnifiedEvent } from "@/types/unified-event";

function unifiedToBoardCase(
  e: UnifiedEvent,
  category: MarketCategory
): LiveMarketCase | null {
  const meta = e.market_meta ?? null;
  const conditionId = meta?.contract_id?.trim();
  if (!conditionId) return null;

  return {
    id: conditionId,
    headline: e.headline,
    summary: "",
    body_text: null,
    published_at: e.published_at,
    start_at: meta?.start_date ?? e.published_at ?? null,
    end_at: meta?.resolution_date ?? null,
    yes_price: meta?.yes_price ?? null,
    no_price: meta?.no_price ?? null,
    venue: meta?.venue ?? null,
    volume_24h: meta?.volume_24h ?? null,
    category,
    contract_id: conditionId,
    clob_token_ids: [],
    event_id: meta?.event_id ?? null,
    event_title: meta?.event_title ?? null,
    event_slug: meta?.event_slug ?? null,
    group_item_title: meta?.group_item_title ?? null,
    polymarket_url: polymarketTradeUrl(meta),
    closed: Boolean(meta?.closed),
    impacts: [],
    one_hour_change: meta?.one_hour_change ?? null,
    one_day_change: meta?.one_day_change ?? null,
    volume_1wk: meta?.volume_1wk ?? null,
    liquidity: meta?.liquidity ?? null,
  };
}

// Live Polymarket events page. Cached slim so the board does not re-download
// full Gamma payloads (descriptions blow past the cache size limit).
async function loadMarketsPageLiveUncached(options: {
  offset?: number;
  limit?: number;
  category?: MarketCategory | "all";
}): Promise<{
  groups: MarketEventGroup[];
  markets: LiveMarketCase[];
  nextOffset: number;
  hasMore: boolean;
  fetched: number;
}> {
  const offset = Math.max(options.offset ?? 0, 0);
  const limit = Math.min(Math.max(options.limit ?? 12, 1), 25);
  const category = options.category ?? "all";

  // Over-fetch a bit when filtering by category so the page isn't empty
  const tagSlug =
    category === "all" || category === "more" ? null : categoryTagSlug(category);
  const pull = tagSlug
    ? category === "sport"
      ? Math.min(limit * 3, 50)
      : limit
    : category === "more"
      ? Math.min(limit * 4, 50)
      : limit;
  const bundles = await fetchPolymarketEventPage(pull, offset, tagSlug);
  if (bundles.length === 0) {
    return {
      groups: [],
      markets: [],
      nextOffset: offset,
      hasMore: false,
      fetched: 0,
    };
  }

  const ordered: MarketEventGroup[] = [];
  for (const bundle of bundles) {
    const markets: LiveMarketCase[] = [];
    const categories: MarketCategory[] = bundle.categories?.length
      ? bundle.categories
      : ["more"];
    const cat: MarketCategory = categories[0] ?? "more";
    if (category !== "all" && !categories.includes(category)) continue;

    for (const e of bundle.markets) {
      const row = unifiedToBoardCase(e, cat);
      // Board only lists open outcomes — closed/settled subtrades stay off the list.
      if (row && !row.closed) markets.push(row);
    }
    if (markets.length === 0) continue;

    ordered.push({
      event_id: bundle.event_id,
      event_title: bundle.event_title,
      event_slug: bundle.event_slug,
      polymarket_url: polymarketEventUrl(bundle.event_slug),
      category: cat,
      volume_24h: bundle.volume_24h || null,
      markets,
    });
    if (ordered.length >= limit) break;
  }

  return {
    groups: ordered,
    markets: ordered.flatMap((g) => g.markets),
    nextOffset: offset + bundles.length,
    hasMore: bundles.length >= pull,
    fetched: bundles.length,
  };
}

const loadMarketsPageCached = unstable_cache(
  async (offset: number, limit: number, category: string) =>
    loadMarketsPageLiveUncached({
      offset,
      limit,
      category: category as MarketCategory | "all",
    }),
  ["markets-board-open-only-v2"],
  { revalidate: 30 }
);

export function loadMarketsPageLive(options: {
  offset?: number;
  limit?: number;
  category?: MarketCategory | "all";
}) {
  const offset = Math.max(options.offset ?? 0, 0);
  const limit = Math.min(Math.max(options.limit ?? 12, 1), 25);
  const category = options.category ?? "all";
  return loadMarketsPageCached(offset, limit, category);
}

// Alias — markets are always live from Polymarket now.
export const loadMarketsPageFromDb = loadMarketsPageLive;
export const loadMarketsPage = loadMarketsPageLive;
