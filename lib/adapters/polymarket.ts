import { unstable_cache } from "next/cache";
import {
  categoriesForEvent,
  type MarketCategory,
} from "@/lib/classify-category";
import { contentHash } from "@/lib/hash";
import type { UnifiedEvent } from "@/types/unified-event";

/** Data-cache window so page views reuse Gamma instead of blocking paint. */
const GAMMA_CACHE_SECONDS = 30;

const GAMMA_EVENTS =
  "https://gamma-api.polymarket.com/events?active=true&closed=false&order=volume24hr&ascending=false";

const GAMMA_MARKETS =
  "https://gamma-api.polymarket.com/markets?active=true&closed=false&order=volume24hr&ascending=false";

type GammaMarket = {
  id?: string;
  conditionId?: string;
  question?: string;
  description?: string;
  slug?: string;
  groupItemTitle?: string;
  createdAt?: string;
  endDate?: string;
  endDateIso?: string;
  active?: boolean;
  closed?: boolean;
  outcomePrices?: string | string[];
  volume24hr?: number;
  volumeNum?: number;
  liquidityNum?: number;
  liquidity?: number | string;
  spread?: number;
  clobTokenIds?: string | string[];
  tags?: Array<string | { label?: string; slug?: string }>;
  events?: Array<{ id?: string; title?: string; slug?: string }>;
};

type GammaEvent = {
  id?: string;
  slug?: string;
  title?: string;
  description?: string;
  volume24hr?: number;
  volume?: number;
  closed?: boolean;
  tags?: GammaMarket["tags"];
  markets?: GammaMarket[];
};

export type PolymarketEventBundle = {
  event_id: string;
  event_title: string;
  event_slug: string | null;
  volume_24h: number;
  categories: MarketCategory[];
  markets: UnifiedEvent[];
};

function parseClobTokenIds(raw: GammaMarket["clobTokenIds"]): string[] {
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
    } catch {
      return [];
    }
  }
  return [];
}

function parsePrices(raw: GammaMarket["outcomePrices"]): [number, number] {
  let values: string[] = [];
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) values = parsed.map(String);
    } catch {
      values = [];
    }
  } else if (Array.isArray(raw)) {
    values = raw.map(String);
  }
  const yes = Number.parseFloat(values[0] ?? "0.5");
  const no = Number.parseFloat(
    values[1] ?? String(1 - (Number.isFinite(yes) ? yes : 0.5))
  );
  return [
    Number.isFinite(yes) ? yes : 0.5,
    Number.isFinite(no) ? no : 0.5,
  ];
}

function tagLabels(tags: GammaMarket["tags"]): string[] {
  if (!tags?.length) return [];
  return tags
    .map((tag) => (typeof tag === "string" ? tag : tag.label ?? tag.slug ?? ""))
    .filter(Boolean);
}

export function normalisePolymarketContract(
  raw: GammaMarket,
  parent?: {
    event_id: string;
    event_title: string;
    event_slug: string | null;
    tags?: GammaMarket["tags"];
  }
): UnifiedEvent | null {
  const headline = raw.question?.trim();
  if (!headline) return null;

  const contractId = String(raw.conditionId ?? raw.id ?? "");
  if (!contractId) return null;

  const [yes, no] = parsePrices(raw.outcomePrices);
  const startRaw = raw.createdAt?.trim() || null;
  const endRaw = (raw.endDateIso ?? raw.endDate)?.trim() || null;
  const published =
    startRaw ?? endRaw ?? new Date().toISOString();
  const keywords = tagLabels([...(parent?.tags ?? []), ...(raw.tags ?? [])]);
  const eventTitle = parent?.event_title ?? raw.events?.[0]?.title ?? headline;
  const eventId =
    parent?.event_id ??
    (raw.events?.[0]?.id ? String(raw.events[0].id) : contractId);
  const eventSlug =
    parent?.event_slug ?? raw.events?.[0]?.slug ?? raw.slug ?? null;
  const groupItem = raw.groupItemTitle?.trim() || null;
  const category = categoriesForEvent(
    `${eventTitle} ${headline} ${groupItem ?? ""}`,
    [...(parent?.tags ?? []), ...(raw.tags ?? [])]
  )[0]!;
  const now = new Date().toISOString();
  const settled =
    (yes >= 0.98 && no <= 0.02) || (no >= 0.98 && yes <= 0.02);
  // Do not treat active=false alone as closed — nested outcomes are often inactive.
  const closed = raw.closed === true || settled;

  return {
    id: crypto.randomUUID(),
    source_type: "market_contract",
    source_platform: "polymarket",
    headline,
    summary: (raw.description ?? headline).slice(0, 300),
    body_text: raw.description ?? undefined,
    published_at: new Date(published).toISOString(),
    ingested_at: now,
    sector: [category],
    entities: groupItem ? [groupItem] : [],
    geo_tags: [],
    keywords,
    market_meta: {
      venue: "polymarket",
      contract_id: contractId,
      clob_token_ids: parseClobTokenIds(raw.clobTokenIds),
      slug: raw.slug,
      event_id: eventId,
      event_slug: eventSlug ?? undefined,
      event_title: eventTitle,
      group_item_title: groupItem ?? undefined,
      start_date: startRaw ? new Date(startRaw).toISOString() : undefined,
      resolution_date: endRaw ? new Date(endRaw).toISOString() : undefined,
      yes_price: yes,
      no_price: no,
      volume_24h: Number(raw.volume24hr ?? raw.volumeNum ?? 0) || 0,
      liquidity: Number(raw.liquidityNum ?? raw.liquidity ?? 0) || 0,
      spread: Number(raw.spread ?? 0) || 0,
      maker_fee: 0,
      taker_fee: 0.02,
      resolution_conditions: raw.description ?? "",
      closed,
    },
    content_hash: contentHash(headline, "polymarket"),
  };
}

/** Paginate parent events; each bundle includes nested outcome markets. */
export async function fetchPolymarketEventPage(
  limit = 20,
  offset = 0,
  tagSlug?: string | null
): Promise<PolymarketEventBundle[]> {
  const take = Math.min(Math.max(limit, 1), 50);
  const start = Math.max(offset, 0);
  const tag = tagSlug?.trim();
  const url = `${GAMMA_EVENTS}&limit=${take}&offset=${start}${
    tag ? `&tag_slug=${encodeURIComponent(tag)}` : ""
  }`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: GAMMA_CACHE_SECONDS },
  });
  if (!res.ok) {
    throw new Error(`Polymarket Gamma events error ${res.status}`);
  }
  const data = (await res.json()) as GammaEvent[];
  if (!Array.isArray(data)) {
    throw new Error("Polymarket events returned non-array body");
  }

  const bundles: PolymarketEventBundle[] = [];
  for (const ev of data) {
    const eventId = String(ev.id ?? "");
    const eventTitle = ev.title?.trim();
    if (!eventId || !eventTitle) continue;
    const eventSlug = ev.slug?.trim() || null;
    const parent = {
      event_id: eventId,
      event_title: eventTitle,
      event_slug: eventSlug,
      tags: ev.tags,
    };
    const categories = categoriesForEvent(eventTitle, ev.tags);
    const markets: UnifiedEvent[] = [];
    for (const raw of ev.markets ?? []) {
      const normalised = normalisePolymarketContract(raw, parent);
      if (normalised) markets.push(normalised);
    }
    if (markets.length === 0) continue;
    bundles.push({
      event_id: eventId,
      event_title: eventTitle,
      event_slug: eventSlug,
      volume_24h: Number(ev.volume24hr ?? ev.volume ?? 0) || 0,
      categories,
      markets,
    });
  }
  return bundles;
}

type ClobToken = {
  token_id?: string;
  outcome?: string;
  price?: number;
};

type ClobMarket = {
  condition_id?: string;
  question?: string;
  description?: string;
  market_slug?: string;
  end_date_iso?: string;
  active?: boolean;
  closed?: boolean;
  tokens?: ClobToken[];
  tags?: string[];
};

function normaliseClobMarket(raw: ClobMarket): UnifiedEvent | null {
  const headline = raw.question?.trim();
  const contractId = String(raw.condition_id ?? "").trim();
  if (!headline || !contractId) return null;

  const tokens = raw.tokens ?? [];
  const yesTok = tokens.find((t) => /yes/i.test(t.outcome ?? "")) ?? tokens[0];
  const noTok = tokens.find((t) => /no/i.test(t.outcome ?? "")) ?? tokens[1];
  const yes = Number(yesTok?.price);
  const no = Number(noTok?.price);
  const yesPrice = Number.isFinite(yes) ? yes : 0.5;
  const noPrice = Number.isFinite(no) ? no : 0.5;
  const clobTokenIds = tokens
    .map((t) => String(t.token_id ?? "").trim())
    .filter(Boolean);
  const now = new Date().toISOString();
  const keywords = (raw.tags ?? []).filter(Boolean);
  const category = categoriesForEvent(headline, raw.tags ?? [])[0]!;
  const settled =
    (yesPrice >= 0.98 && noPrice <= 0.02) ||
    (noPrice >= 0.98 && yesPrice <= 0.02);
  const closed = raw.closed === true || settled;

  return {
    id: crypto.randomUUID(),
    source_type: "market_contract",
    source_platform: "polymarket",
    headline,
    summary: (raw.description ?? headline).slice(0, 300),
    body_text: raw.description ?? undefined,
    published_at: now,
    ingested_at: now,
    sector: [category],
    entities: [],
    geo_tags: [],
    keywords,
    market_meta: {
      venue: "polymarket",
      contract_id: contractId,
      clob_token_ids: clobTokenIds,
      slug: raw.market_slug,
      event_id: contractId,
      event_slug: raw.market_slug,
      event_title: headline,
      start_date: undefined,
      resolution_date: raw.end_date_iso
        ? new Date(raw.end_date_iso).toISOString()
        : undefined,
      yes_price: yesPrice,
      no_price: noPrice,
      volume_24h: 0,
      liquidity: 0,
      spread: 0,
      maker_fee: 0,
      taker_fee: 0.02,
      resolution_conditions: raw.description ?? "",
      closed,
    },
    content_hash: contentHash(headline, "polymarket"),
  };
}

async function fetchGammaMarketByConditionIds(
  conditionId: string
): Promise<UnifiedEvent | null> {
  const url = `https://gamma-api.polymarket.com/markets?condition_ids=${encodeURIComponent(conditionId)}&limit=1`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: GAMMA_CACHE_SECONDS },
  });
  if (!res.ok) {
    throw new Error(`Polymarket Gamma market lookup error ${res.status}`);
  }
  const data = (await res.json()) as GammaMarket[];
  if (!Array.isArray(data) || data.length === 0) return null;
  return normalisePolymarketContract(data[0]!);
}

/** Nested / inactive outcomes often missing from condition_ids — resolve via parent event. */
export async function fetchPolymarketMarketInEvent(
  conditionId: string,
  eventSlug: string
): Promise<UnifiedEvent | null> {
  const id = conditionId.trim();
  const slug = eventSlug.trim();
  if (!id || !slug) return null;
  const url = `https://gamma-api.polymarket.com/events?slug=${encodeURIComponent(slug)}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: GAMMA_CACHE_SECONDS },
  });
  if (!res.ok) {
    throw new Error(`Polymarket Gamma event lookup error ${res.status}`);
  }
  const data = (await res.json()) as GammaEvent[];
  const ev = Array.isArray(data) ? data[0] : null;
  if (!ev?.id || !ev.title) return null;
  const parent = {
    event_id: String(ev.id),
    event_title: ev.title.trim(),
    event_slug: ev.slug?.trim() || slug,
  };
  for (const raw of ev.markets ?? []) {
    if (String(raw.conditionId ?? "") !== id) continue;
    return normalisePolymarketContract(raw, parent);
  }
  return null;
}

async function fetchClobMarketByConditionId(
  conditionId: string
): Promise<UnifiedEvent | null> {
  const url = `https://clob.polymarket.com/markets/${encodeURIComponent(conditionId)}`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    next: { revalidate: GAMMA_CACHE_SECONDS },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Polymarket CLOB market lookup error ${res.status}`);
  }
  const data = (await res.json()) as ClobMarket;
  return normaliseClobMarket(data);
}

/**
 * Single market by condition id.
 * Gamma condition_ids misses many nested/inactive outcomes; fall back to parent
 * event (when slug known) then CLOB.
 */
async function fetchPolymarketMarketByConditionIdUncached(
  conditionId: string,
  opts?: { eventSlug?: string | null }
): Promise<UnifiedEvent | null> {
  const id = conditionId.trim();
  if (!id) return null;

  const fromGamma = await fetchGammaMarketByConditionIds(id);
  if (fromGamma) return fromGamma;

  const eventSlug = opts?.eventSlug?.trim();
  if (eventSlug) {
    const fromEvent = await fetchPolymarketMarketInEvent(id, eventSlug);
    if (fromEvent) return fromEvent;
  }

  return fetchClobMarketByConditionId(id);
}

const loadCachedMarket = unstable_cache(
  async (conditionId: string, eventSlug: string) =>
    fetchPolymarketMarketByConditionIdUncached(conditionId, {
      eventSlug: eventSlug || null,
    }),
  ["gamma-market"],
  { revalidate: GAMMA_CACHE_SECONDS }
);

export function fetchPolymarketMarketByConditionId(
  conditionId: string,
  opts?: { eventSlug?: string | null }
): Promise<UnifiedEvent | null> {
  const id = conditionId.trim();
  if (!id) return Promise.resolve(null);
  return loadCachedMarket(id, opts?.eventSlug?.trim() ?? "");
}

export type MarketSearchHit = {
  condition_id: string;
  event_slug: string | null;
  event_title: string;
  market_label: string;
  yes_price: number | null;
  href: string;
};

function marketSearchHref(conditionId: string, eventSlug: string | null): string {
  const base = `/intelligence/${encodeURIComponent(conditionId)}`;
  const slug = eventSlug?.trim();
  if (!slug) return base;
  return `${base}?event=${encodeURIComponent(slug)}`;
}

function queryTokens(q: string): string[] {
  return q
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter((t) => t.length >= 3);
}

function textMatchesQuery(text: string, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const hay = text.toLowerCase();
  return tokens.some((t) => hay.includes(t));
}

/**
 * Live Polymarket public search → open (active) markets only.
 * Filters Gamma's "fallback" top markets when the query has no real hits.
 */
export async function searchPolymarketMarkets(
  query: string,
  limit = 8
): Promise<MarketSearchHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const url = new URL("https://gamma-api.polymarket.com/public-search");
  url.searchParams.set("q", q);
  url.searchParams.set("limit_per_type", "8");
  url.searchParams.set("events_status", "active");
  url.searchParams.set("search_tags", "false");
  url.searchParams.set("search_profiles", "false");

  const res = await fetch(url.toString(), {
    headers: { Accept: "application/json" },
    next: { revalidate: 15 },
  });
  if (!res.ok) {
    throw new Error(`Polymarket search error ${res.status}`);
  }

  const data = (await res.json()) as { events?: GammaEvent[] | null };
  const events = Array.isArray(data.events) ? data.events : [];
  const tokens = queryTokens(q);
  const hits: MarketSearchHit[] = [];
  const cap = Math.min(Math.max(limit, 1), 12);

  for (const ev of events) {
    if (ev.closed === true) continue;
    const eventTitle = (ev.title ?? "").trim();
    const eventSlug = ev.slug?.trim() || null;
    if (!eventTitle) continue;

    const openMarkets = (ev.markets ?? []).filter((m) => {
      if (m.closed === true) return false;
      const settled = (() => {
        const [yes, no] = parsePrices(m.outcomePrices);
        return (
          (yes >= 0.98 && no <= 0.02) || (no >= 0.98 && yes <= 0.02)
        );
      })();
      return !settled;
    });
    if (openMarkets.length === 0) continue;

    // Relevance: event or at least one open market must mention a query token
    const eventOk = textMatchesQuery(
      `${eventTitle} ${ev.description ?? ""}`,
      tokens
    );
    const relevantMarkets = openMarkets.filter((m) =>
      textMatchesQuery(
        `${eventTitle} ${m.question ?? ""} ${m.groupItemTitle ?? ""}`,
        tokens
      )
    );
    if (!eventOk && relevantMarkets.length === 0) continue;

    const pool = (eventOk ? openMarkets : relevantMarkets)
      .slice()
      .sort(
        (a, b) =>
          Number(b.volume24hr ?? b.volumeNum ?? 0) -
          Number(a.volume24hr ?? a.volumeNum ?? 0)
      );

    const maxPerEvent = openMarkets.length === 1 ? 1 : 3;
    for (const m of pool.slice(0, maxPerEvent)) {
      const conditionId = String(m.conditionId ?? "").trim();
      if (!conditionId) continue;
      const [yes] = parsePrices(m.outcomePrices);
      const group = m.groupItemTitle?.trim();
      const marketLabel =
        group ||
        (openMarkets.length === 1
          ? eventTitle
          : (m.question ?? eventTitle).trim());
      hits.push({
        condition_id: conditionId,
        event_slug: eventSlug,
        event_title: eventTitle,
        market_label: marketLabel,
        yes_price: Number.isFinite(yes) ? yes : null,
        href: marketSearchHref(conditionId, eventSlug),
      });
      if (hits.length >= cap) return hits;
    }
  }

  return hits;
}

export async function fetchPolymarketMarkets(
  limit = 50,
  offset = 0
): Promise<UnifiedEvent[]> {
  const pageSize = 50;
  const target = Math.min(Math.max(limit, 1), 200);
  const start = Math.max(offset, 0);
  const collected: UnifiedEvent[] = [];

  for (
    let pageOffset = start;
    collected.length < target;
    pageOffset += pageSize
  ) {
    const take = Math.min(pageSize, target - collected.length);
    const url = `${GAMMA_MARKETS}&limit=${take}&offset=${pageOffset}`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      next: { revalidate: GAMMA_CACHE_SECONDS },
    });
    if (!res.ok) {
      throw new Error(`Polymarket Gamma error ${res.status}`);
    }
    const data = (await res.json()) as GammaMarket[];
    if (!Array.isArray(data) || data.length === 0) break;
    for (const raw of data) {
      const event = normalisePolymarketContract(raw);
      if (event) collected.push(event);
    }
    if (data.length < take) break;
  }

  return collected;
}
