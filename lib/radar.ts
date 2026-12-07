import { PublicKey } from "@solana/web3.js";
import {
  estimateFill,
  getJupiterOrderbook,
  listJupiterMarkets,
} from "@/lib/adapters/jupiter";
import { fetchClobAsks } from "@/lib/adapters/polymarket-clob";
import { sql } from "@/lib/db";
import { getMarketCaseById, type LiveMarketCase } from "@/lib/intel-live";
import { loadMarketsPageLive } from "@/lib/markets-feed";
import { readOnlyPmAmm } from "@/lib/pm-amm/client";
import { quoteSwap } from "@/lib/pm-amm/helpers";
import { caseHref, listMirroredMarkets } from "@/lib/venues";

export type RadarMarket = {
  id: string;
  title: string;
  href: string;
  yesPrice: number | null;
  change1h: number | null;
  change24h: number | null;
  volume24h: number | null;
  avgDailyVolume: number | null;
};

export type CatalystAlert = {
  newsId: string;
  newsHeadline: string;
  newsUrl: string | null;
  source: string;
  publishedAt: string;
  market: RadarMarket;
  matched: string[];
};

export type ExecutionRow = {
  conditionId: string;
  title: string;
  href: string;
  usd: number;
  polymarket: number | null;
  jupiter: number | null;
  jupiterUrl: string | null;
  predict: number | null;
  predictUrl: string | null;
};

function marketTitle(m: LiveMarketCase): string {
  return m.event_title && m.group_item_title
    ? `${m.event_title} · ${m.group_item_title}`
    : m.headline;
}

function toRadar(m: LiveMarketCase): RadarMarket {
  const wk = m.volume_1wk ?? null;
  const day = m.volume_24h ?? 0;
  // A week total barely above today's means the market is new — no baseline yet.
  const hasHistory = wk != null && wk > day * 1.25;
  return {
    id: m.id,
    title: marketTitle(m),
    href: caseHref(m.id, m.event_slug),
    yesPrice: m.yes_price,
    change1h: m.one_hour_change ?? null,
    change24h: m.one_day_change ?? null,
    volume24h: m.volume_24h,
    avgDailyVolume: hasHistory ? wk! / 7 : null,
  };
}

/** Top-of-board open Polymarket markets (two pages ≈ 50 events). */
export async function loadRadarUniverse(): Promise<RadarMarket[]> {
  const pages = await Promise.all([
    loadMarketsPageLive({ offset: 0, limit: 25 }).catch(() => null),
    loadMarketsPageLive({ offset: 25, limit: 25 }).catch(() => null),
  ]);
  const seen = new Set<string>();
  const out: RadarMarket[] = [];
  for (const page of pages) {
    for (const m of page?.markets ?? []) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      out.push(toRadar(m));
    }
  }
  return out;
}

export function priceAnomalies(markets: RadarMarket[], limit = 8): RadarMarket[] {
  return markets
    .filter(
      (m) =>
        Math.abs(m.change1h ?? 0) >= 0.03 || Math.abs(m.change24h ?? 0) >= 0.08
    )
    .sort(
      (a, b) =>
        Math.max(Math.abs(b.change1h ?? 0) * 2, Math.abs(b.change24h ?? 0)) -
        Math.max(Math.abs(a.change1h ?? 0) * 2, Math.abs(a.change24h ?? 0))
    )
    .slice(0, limit);
}

export function volumeSpikes(markets: RadarMarket[], limit = 8): RadarMarket[] {
  return markets
    .filter(
      (m) =>
        m.volume24h != null &&
        m.volume24h >= 5_000 &&
        m.avgDailyVolume != null &&
        m.volume24h / m.avgDailyVolume > 2
    )
    .sort(
      (a, b) => b.volume24h! / b.avgDailyVolume! - a.volume24h! / a.avgDailyVolume!
    )
    .slice(0, limit);
}

const STOP = new Set(
  "will that this with from have been what when where which their there about after before into over than then they them more most such only also other some your than does each just make like over under between against during would could should yes no market price odds win wins winner year years month week day today 2025 2026 2027 by end the and for are not january february march april june july august september october november december decision above below number reach hit high higher lower again first last next game match total over".split(
    " "
  )
);

function tokens(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOP.has(w))
  );
}

type NewsRow = {
  id: string;
  headline: string;
  source_platform: string;
  url: string | null;
  published_at: string;
  keywords: string[];
  entities: string[];
};

async function loadRecentNews(limit = 200): Promise<NewsRow[]> {
  try {
    for (const hours of [6, 24, 72]) {
      const news = (await sql()`
        SELECT id::text AS id, headline, source_platform, news_meta->>'url' AS url,
               published_at::text AS published_at, keywords, entities
        FROM unified_events
        WHERE published_at > now() - make_interval(hours => ${hours})
          AND source_platform IS DISTINCT FROM 'polymarket'
        ORDER BY published_at DESC
        LIMIT ${limit}
      `) as NewsRow[];
      if (news.length >= 8) return news;
    }
  } catch {
    /* empty */
  }
  return [];
}

function bestMarketMatch(
  n: NewsRow,
  marketTokens: Array<{ m: RadarMarket; t: Set<string> }>,
  usedMarkets?: Set<string>
): { m: RadarMarket; matched: string[] } | null {
  const nt = tokens(
    `${n.headline} ${(n.keywords ?? []).join(" ")} ${(n.entities ?? []).join(" ")}`
  );
  let best: { m: RadarMarket; matched: string[] } | null = null;
  for (const { m, t } of marketTokens) {
    if (usedMarkets?.has(m.id)) continue;
    const matched = [...t].filter((w) => nt.has(w));
    if (matched.length >= 2 && (!best || matched.length > best.matched.length)) {
      best = { m, matched };
    }
  }
  return best;
}

/** Recent news matched to board markets by shared salient terms. */
export async function catalystAlerts(
  markets: RadarMarket[],
  limit = 8
): Promise<CatalystAlert[]> {
  const news = await loadRecentNews();
  if (news.length === 0) return [];

  const marketTokens = markets.map((m) => ({ m, t: tokens(m.title) }));
  const alerts: CatalystAlert[] = [];
  const usedMarkets = new Set<string>();
  for (const n of news) {
    const best = bestMarketMatch(n, marketTokens, usedMarkets);
    if (!best) continue;
    usedMarkets.add(best.m.id);
    alerts.push({
      newsId: n.id,
      newsHeadline: n.headline,
      newsUrl: n.url,
      source: n.source_platform,
      publishedAt: n.published_at,
      market: best.m,
      matched: best.matched.slice(0, 4),
    });
    if (alerts.length >= limit) break;
  }
  return alerts;
}

export type NewsGap = {
  newsId: string;
  headline: string;
  url: string | null;
  source: string;
  publishedAt: string;
  /** Suggested binary market question derived from the headline. */
  suggestedQuestion: string;
};

function suggestQuestion(headline: string): string {
  const h = headline.replace(/\s+/g, " ").trim();
  if (/^(will|does|is|are|can|has|have|should)\b/i.test(h)) {
    return h.endsWith("?") ? h : `${h}?`;
  }
  // Soft binary framing — editable in the create modal.
  const clipped = h.length > 140 ? `${h.slice(0, 137).trimEnd()}…` : h;
  return `Will this resolve as reported: ${clipped}?`;
}

/**
 * Radar news that does not clearly map to an existing board market —
 * the Create market funnel.
 */
export async function unmatchedNewsGaps(
  markets: RadarMarket[],
  limit = 40
): Promise<NewsGap[]> {
  const news = await loadRecentNews(250);
  if (news.length === 0) return [];
  const marketTokens = markets.map((m) => ({ m, t: tokens(m.title) }));
  const gaps: NewsGap[] = [];
  const seen = new Set<string>();
  for (const n of news) {
    if (seen.has(n.headline.toLowerCase())) continue;
    const best = bestMarketMatch(n, marketTokens);
    if (best) continue; // already covered by a live market
    seen.add(n.headline.toLowerCase());
    gaps.push({
      newsId: n.id,
      headline: n.headline,
      url: n.url,
      source: n.source_platform,
      publishedAt: n.published_at,
      suggestedQuestion: suggestQuestion(n.headline),
    });
    if (gaps.length >= limit) break;
  }
  return gaps;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Average YES fill price for `usd` on each venue that lists the same contract.
 * Jupiter matches by Polymarket conditionId; PREDICT via Vantage mirrors.
 */
export async function executionComparison(usd = 100, limit = 5): Promise<ExecutionRow[]> {
  const [jup, mirrors] = await Promise.all([
    listJupiterMarkets({ limit: 40 }),
    listMirroredMarkets(),
  ]);
  const seenEvents = new Set<string>();
  const jupByCondition = new Map(
    jup
      .filter((m) => {
        if (m.provider !== "polymarket" || !m.conditionId || seenEvents.has(m.eventId)) {
          return false;
        }
        seenEvents.add(m.eventId);
        return true;
      })
      .map((m) => [m.conditionId!.toLowerCase(), m])
  );
  const mirrorByCondition = new Map(
    mirrors.filter((m) => !m.resolved).map((m) => [m.condition_id.toLowerCase(), m])
  );
  const ids = [
    ...new Set([...mirrorByCondition.keys(), ...jupByCondition.keys()]),
  ].slice(0, limit);

  const amm = readOnlyPmAmm();

  // Keyless Jupiter allows ~0.5 rps, so books are pulled one at a time.
  const keyless = !process.env.JUP_API_KEY?.trim();
  const jupiterPrices = (async () => {
    const out = new Map<string, number | null>();
    let first = true;
    for (const id of ids) {
      const j = jupByCondition.get(id);
      if (!j) continue;
      if (keyless && !first) await sleep(2_100);
      first = false;
      const book = await getJupiterOrderbook(j.marketId);
      const fill = book ? estimateFill(book.yesAsks, usd) : null;
      out.set(id, fill?.avgPrice ?? j.buyYes ?? null);
    }
    return out;
  })();

  const partial = await Promise.all(
    ids.map(async (id) => {
      const j = jupByCondition.get(id) ?? null;
      const mirror = mirrorByCondition.get(id) ?? null;
      const market = await getMarketCaseById(id, {
        eventSlug: mirror?.event_slug ?? j?.eventSlug ?? null,
      }).catch(() => null);
      if (!market || market.closed) return null;

      const yesToken = market.clob_token_ids[0] ?? "";
      const [polyFill, predictPrice] = await Promise.all([
        yesToken ? fetchClobAsks(yesToken).then((a) => estimateFill(a, usd)) : null,
        mirror
          ? amm
              .fetchMarket(new PublicKey(mirror.market_pda))
              .then((m) => {
                if (!m) return null;
                const q = quoteSwap(m, "usdcToYes", Math.round(usd * 1e6));
                return q.out > 0 ? usd / (q.out / 1e6) : null;
              })
              .catch(() => null)
          : null,
      ]);

      return {
        id,
        row: {
          conditionId: market.id,
          title: marketTitle(market),
          href: caseHref(market.id, market.event_slug),
          usd,
          polymarket: polyFill?.avgPrice ?? null,
          jupiter: null,
          jupiterUrl: j?.url ?? null,
          predict: predictPrice,
          predictUrl: mirror
            ? `/intelligence/predict/${encodeURIComponent(mirror.market_pda)}`
            : null,
        } satisfies ExecutionRow,
      };
    })
  );

  const jupPrices = await jupiterPrices;
  return partial
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .map(({ id, row }) => ({ ...row, jupiter: jupPrices.get(id) ?? null }));
}
