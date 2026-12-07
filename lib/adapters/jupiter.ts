/**
 * Jupiter Prediction Market API (Solana). Read-only here: trading is mainnet-only,
 * so the app links out to jup.ag for execution.
 * https://developers.jup.ag/docs/prediction
 */

const BASE = "https://api.jup.ag/prediction/v1";
const MICRO = 1_000_000;

export type JupiterMarket = {
  marketId: string;
  eventId: string;
  provider: string;
  title: string;
  eventTitle: string;
  eventSlug: string | null;
  category: string;
  status: string;
  result: "yes" | "no" | null;
  conditionId: string | null;
  buyYes: number | null;
  sellYes: number | null;
  buyNo: number | null;
  sellNo: number | null;
  volumeUsd: number;
  closeTime: number | null;
  rules: string;
  url: string;
};

type RawMarket = {
  provider?: string;
  marketId: string;
  status?: string;
  result?: string | null;
  title?: string;
  closeTime?: number | null;
  rulesPrimary?: string;
  conditionId?: string | null;
  pricing?: {
    buyYesPriceUsd?: number | null;
    sellYesPriceUsd?: number | null;
    buyNoPriceUsd?: number | null;
    sellNoPriceUsd?: number | null;
    volume?: number | null;
  };
};

type RawEvent = {
  eventId: string;
  category?: string;
  metadata?: { slug?: string; title?: string };
  volumeUsd?: string;
  markets?: RawMarket[];
};

export type JupiterOrderbook = {
  /** Price levels to BUY yes: [price 0-1, contracts], cheapest first. */
  yesAsks: Array<[number, number]>;
  noAsks: Array<[number, number]>;
};

function headers(): HeadersInit {
  const key = process.env.JUP_API_KEY?.trim();
  return key ? { "x-api-key": key, accept: "application/json" } : { accept: "application/json" };
}

async function get<T>(path: string, revalidate = 60): Promise<T | null> {
  try {
    const res = await fetch(`${BASE}${path}`, {
      headers: headers(),
      next: { revalidate },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function micro(v: number | null | undefined): number | null {
  if (v == null || !Number.isFinite(Number(v))) return null;
  return Number(v) / MICRO;
}

export function jupiterEventUrl(eventId: string): string {
  return `https://jup.ag/prediction/${encodeURIComponent(eventId)}`;
}

function mapMarket(ev: RawEvent, m: RawMarket): JupiterMarket {
  const title = m.title?.trim() || ev.metadata?.title || m.marketId;
  return {
    marketId: m.marketId,
    eventId: ev.eventId,
    provider: m.provider ?? "unknown",
    title,
    eventTitle: ev.metadata?.title ?? title,
    eventSlug: ev.metadata?.slug ?? null,
    category: ev.category ?? "all",
    status: m.status ?? "open",
    result: m.result === "yes" || m.result === "no" ? m.result : null,
    conditionId: m.conditionId ?? null,
    buyYes: micro(m.pricing?.buyYesPriceUsd),
    sellYes: micro(m.pricing?.sellYesPriceUsd),
    buyNo: micro(m.pricing?.buyNoPriceUsd),
    sellNo: micro(m.pricing?.sellNoPriceUsd),
    volumeUsd: Number(m.pricing?.volume ?? 0) || 0,
    closeTime: m.closeTime ?? null,
    rules: m.rulesPrimary ?? "",
    url: jupiterEventUrl(ev.eventId),
  };
}

function flatten(events: RawEvent[]): JupiterMarket[] {
  const out: JupiterMarket[] = [];
  for (const ev of events) {
    for (const m of ev.markets ?? []) {
      if (m.status && m.status !== "open") continue;
      out.push(mapMarket(ev, m));
    }
  }
  return out;
}

// Event listings run to several MB (over the 2MB fetch-cache limit), so keep
// the slim mapped result in memory instead.
const LIST_TTL_MS = 60_000;
const listCache = new Map<string, { at: number; markets: JupiterMarket[] }>();
const listInflight = new Map<string, Promise<JupiterMarket[]>>();

export async function listJupiterMarkets(opts: {
  category?: string;
  filter?: "trending" | "new" | "live" | "upcoming";
  limit?: number;
} = {}): Promise<JupiterMarket[]> {
  const params = new URLSearchParams({
    includeMarkets: "true",
    filter: opts.filter ?? "trending",
    start: "0",
    end: String(opts.limit ?? 20),
  });
  if (opts.category && opts.category !== "all") params.set("category", opts.category);
  const key = params.toString();

  const hit = listCache.get(key);
  if (hit && Date.now() - hit.at < LIST_TTL_MS) return hit.markets;

  let pending = listInflight.get(key);
  if (!pending) {
    pending = (async () => {
      try {
        const res = await fetch(`${BASE}/events?${key}`, {
          headers: headers(),
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) return hit?.markets ?? [];
        const data = (await res.json()) as { data?: RawEvent[] };
        const markets = flatten(data.data ?? []);
        listCache.set(key, { at: Date.now(), markets });
        return markets;
      } catch {
        return hit?.markets ?? [];
      } finally {
        listInflight.delete(key);
      }
    })();
    listInflight.set(key, pending);
  }
  // Serve stale data while refreshing.
  return hit ? hit.markets : pending;
}

export async function searchJupiterMarkets(
  query: string,
  limit = 8
): Promise<JupiterMarket[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const params = new URLSearchParams({ query: q.slice(0, 80), limit: String(limit) });
  const data = await get<{ data?: RawEvent[] }>(`/events/search?${params}`, 120);
  return flatten(data?.data ?? []);
}

/** Find the Jupiter listing of a Polymarket market by its conditionId. */
export async function findJupiterByConditionId(
  conditionId: string,
  searchHint: string
): Promise<JupiterMarket | null> {
  const id = conditionId.toLowerCase();
  const hits = await searchJupiterMarkets(searchHint, 10);
  return hits.find((m) => m.conditionId?.toLowerCase() === id) ?? null;
}

export async function getJupiterOrderbook(
  marketId: string
): Promise<JupiterOrderbook | null> {
  const raw = await get<{
    yes_dollars?: Array<[string, number]>;
    no_dollars?: Array<[string, number]>;
  }>(`/orderbook/${encodeURIComponent(marketId)}`, 15);
  if (!raw) return null;
  // Book lists bids per side; buying YES fills against NO bids at (1 - price).
  const toAsks = (bids: Array<[string, number]> = []) =>
    bids
      .map(([p, q]) => [1 - Number(p), Number(q)] as [number, number])
      .filter(([p, q]) => p > 0 && p < 1 && q > 0)
      .sort((a, b) => a[0] - b[0]);
  return {
    yesAsks: toAsks(raw.no_dollars),
    noAsks: toAsks(raw.yes_dollars),
  };
}

/** Average fill price for spending `usd` against ask levels; null if book is too thin. */
export function estimateFill(
  asks: Array<[number, number]>,
  usd: number
): { avgPrice: number; contracts: number } | null {
  let remaining = usd;
  let contracts = 0;
  for (const [price, qty] of asks) {
    const cost = price * qty;
    if (cost >= remaining) {
      contracts += remaining / price;
      remaining = 0;
      break;
    }
    contracts += qty;
    remaining -= cost;
  }
  if (remaining > 0 || contracts === 0) return null;
  return { avgPrice: usd / contracts, contracts };
}
