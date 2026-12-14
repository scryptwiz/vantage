import { listJupiterMarkets, type JupiterMarket } from "@/lib/adapters/jupiter";
import { listKashMarkets, type KashMarket } from "@/lib/adapters/kash";
import { listPmAmmMarkets } from "@/lib/adapters/pm-amm";
import { sql } from "@/lib/db";
import type { LiveMarketCase } from "@/lib/intel-live";
import { loadMarketsPageLive } from "@/lib/markets-feed";
import type { PmAmmMarket } from "@/lib/pm-amm/client";
import type { VenueMarket } from "@/types/market";

export type MirroredMarketRow = {
  condition_id: string;
  event_slug: string | null;
  headline: string;
  market_pda: string;
  market_id: string | null;
  initial_price_bps: number;
  end_at: string;
  signature: string;
  resolved: boolean;
  outcome: "yes" | "no" | null;
};

export function caseHref(conditionId: string, eventSlug?: string | null): string {
  const base = `/intelligence/${encodeURIComponent(conditionId)}`;
  const slug = eventSlug?.trim();
  return slug ? `${base}?event=${encodeURIComponent(slug)}` : base;
}

export function predictHref(pda: string): string {
  return `/intelligence/predict/${encodeURIComponent(pda)}`;
}

export function kashHref(id: string): string {
  return `/intelligence/kash/${encodeURIComponent(id)}`;
}

export async function listMirroredMarkets(): Promise<MirroredMarketRow[]> {
  try {
    const rows = (await sql()`
      SELECT condition_id, event_slug, headline, market_pda, market_id::text AS market_id,
             initial_price_bps, end_at::text AS end_at, signature, resolved, outcome
      FROM mirrored_markets
      ORDER BY created_at DESC
      LIMIT 200
    `) as MirroredMarketRow[];
    return rows;
  } catch {
    return [];
  }
}

export async function getMirrorByConditionId(
  conditionId: string
): Promise<MirroredMarketRow | null> {
  try {
    const rows = (await sql()`
      SELECT condition_id, event_slug, headline, market_pda, market_id::text AS market_id,
             initial_price_bps, end_at::text AS end_at, signature, resolved, outcome
      FROM mirrored_markets WHERE condition_id = ${conditionId} LIMIT 1
    `) as MirroredMarketRow[];
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function getMirrorByPda(pda: string): Promise<MirroredMarketRow | null> {
  try {
    const rows = (await sql()`
      SELECT condition_id, event_slug, headline, market_pda, market_id::text AS market_id,
             initial_price_bps, end_at::text AS end_at, signature, resolved, outcome
      FROM mirrored_markets WHERE market_pda = ${pda} LIMIT 1
    `) as MirroredMarketRow[];
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export function polymarketToVenue(
  m: LiveMarketCase,
  alsoOn: VenueMarket["alsoOn"]
): VenueMarket {
  return {
    venue: "polymarket",
    id: m.id,
    title: m.group_item_title && m.event_title ? `${m.event_title} · ${m.group_item_title}` : m.headline,
    subtitle: m.event_title,
    category: m.category,
    yesPrice: m.yes_price,
    noPrice: m.no_price,
    change1h: m.one_hour_change ?? null,
    volume24h: m.volume_24h,
    endsAt: m.end_at,
    href: caseHref(m.id, m.event_slug),
    externalUrl: m.polymarket_url,
    alsoOn,
    conditionId: m.id,
  };
}

export function jupiterToVenue(m: JupiterMarket): VenueMarket {
  const leg =
    m.title && m.title !== m.eventTitle ? m.title : null;
  const title = leg ? `${m.eventTitle} · ${leg}` : m.eventTitle;
  return {
    venue: "jupiter",
    id: m.marketId,
    title,
    subtitle: m.provider === "polymarket" ? "Polymarket liquidity" : m.provider,
    category: m.category,
    yesPrice: m.buyYes,
    noPrice: m.buyNo,
    change1h: null,
    volume24h: m.volumeUsd || null,
    endsAt: m.closeTime ? new Date(m.closeTime * 1000).toISOString() : null,
    href: m.conditionId ? caseHref(m.conditionId, m.eventSlug) : m.url,
    externalUrl: m.url,
    alsoOn: m.provider === "polymarket" && m.conditionId ? ["polymarket"] : [],
    conditionId: m.conditionId,
    eventId: m.eventId,
    eventTitle: m.eventTitle,
    legTitle: leg,
  };
}

export function pmAmmToVenue(
  m: PmAmmMarket,
  mirror?: MirroredMarketRow | null
): VenueMarket {
  return {
    venue: "predict",
    id: m.pda,
    title: m.name,
    subtitle: mirror ? "Mirrored from Polymarket · devnet" : "PREDICT devnet",
    category: "crypto",
    yesPrice: m.price,
    noPrice: 1 - m.price,
    change1h: null,
    volume24h: null,
    endsAt: new Date(m.endTs * 1000).toISOString(),
    href: predictHref(m.pda),
    externalUrl: m.url,
    alsoOn: mirror ? ["polymarket"] : [],
    conditionId: mirror?.condition_id ?? null,
  };
}

export function kashToVenue(m: KashMarket): VenueMarket {
  const binary = m.outcomeCount <= 2;
  const yesLabel = m.outcomes[0]?.label;
  const noLabel = m.outcomes[1]?.label;
  const subtitle =
    m.chain === "solana"
      ? "Kash · Solana"
      : m.chain === "evm"
        ? "Kash · EVM"
        : "Kash";
  return {
    venue: "kash",
    id: m.id,
    title: m.title,
    subtitle:
      !binary && yesLabel
        ? `${subtitle} · ${m.outcomeCount} outcomes`
        : yesLabel && noLabel
          ? `${subtitle} · ${yesLabel} / ${noLabel}`
          : subtitle,
    category: m.category,
    yesPrice: m.yesPrice,
    noPrice: m.noPrice,
    change1h: null,
    volume24h: m.volumeUsd > 0 ? m.volumeUsd : null,
    endsAt: m.endsAt,
    href: kashHref(m.id),
    externalUrl: m.url,
    alsoOn: [],
    conditionId: null,
    eventId: m.id,
    eventTitle: m.title,
    legTitle: binary ? null : yesLabel ?? null,
  };
}

/** conditionIds of Polymarket contracts that Jupiter also lists. */
export async function jupiterConditionIds(): Promise<Set<string>> {
  const markets = await listJupiterMarkets({ limit: 40 });
  return new Set(
    markets
      .map((m) => m.conditionId?.toLowerCase())
      .filter((id): id is string => Boolean(id))
  );
}

export async function loadVenueMarkets(): Promise<{
  polymarket: VenueMarket[];
  jupiter: VenueMarket[];
  predict: VenueMarket[];
  kash: VenueMarket[];
}> {
  const [poly, jup, amm, mirrors, kash] = await Promise.all([
    loadMarketsPageLive({ offset: 0, limit: 20 }).catch(() => null),
    listJupiterMarkets({ limit: 30 }),
    listPmAmmMarkets(30),
    listMirroredMarkets(),
    listKashMarkets({ limit: 40 }).catch(() => [] as Awaited<ReturnType<typeof listKashMarkets>>),
  ]);
  const jupIds = new Set(
    jup.map((m) => m.conditionId?.toLowerCase()).filter(Boolean) as string[]
  );
  const mirrorByCondition = new Map(mirrors.map((m) => [m.condition_id.toLowerCase(), m]));
  const mirrorByPda = new Map(mirrors.map((m) => [m.market_pda, m]));

  const polymarket = (poly?.markets ?? []).map((m) => {
    const alsoOn: VenueMarket["alsoOn"] = [];
    if (jupIds.has(m.id.toLowerCase())) alsoOn.push("jupiter");
    if (mirrorByCondition.has(m.id.toLowerCase())) alsoOn.push("predict");
    return polymarketToVenue(m, alsoOn);
  });

  return {
    polymarket,
    jupiter: jup.map(jupiterToVenue),
    predict: amm.map((m) => pmAmmToVenue(m, mirrorByPda.get(m.pda))),
    kash: kash.map(kashToVenue),
  };
}
