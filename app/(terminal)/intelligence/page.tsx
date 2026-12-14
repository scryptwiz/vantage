import { cache, Suspense } from "react";
import type { AlsoOnMap } from "@/components/intelligence/intel-feed";
import { IntelFilters } from "@/components/intelligence/intel-filters";
import { MarketsInfinite } from "@/components/intelligence/markets-infinite";
import { MarketsSkeleton } from "@/components/intelligence/markets-skeleton";
import { SearchMarketsInfinite } from "@/components/intelligence/search-markets-infinite";
import { VENUE_NAMES } from "@/components/venues/venue-logo";
import { VenueMarketList } from "@/components/venues/venue-market-list";
import { VenueStrip } from "@/components/venues/venue-strip";
import {
  listJupiterMarkets,
  searchJupiterMarkets,
} from "@/lib/adapters/jupiter";
import { listKashMarkets, searchKashMarkets } from "@/lib/adapters/kash";
import { getPmAmmMarkets } from "@/lib/adapters/pm-amm";
import {
  MARKET_CATEGORIES,
  type MarketCategory,
} from "@/lib/classify-category";
import { loadMarketsPageLive } from "@/lib/markets-feed";
import {
  jupiterToVenue,
  kashToVenue,
  listMirroredMarkets,
  pmAmmToVenue,
  predictHref,
} from "@/lib/venues";
import type { TerminalVenue, VenueMarket } from "@/types/market";

const PAGE_SIZE = 12;

const loadFirstPage = cache((category: MarketCategory | "all") =>
  loadMarketsPageLive({
    offset: 0,
    limit: PAGE_SIZE,
    category,
  })
);

function parseCategory(raw: string | undefined): MarketCategory | "all" {
  if (raw && (MARKET_CATEGORIES as string[]).includes(raw)) {
    return raw as MarketCategory;
  }
  return "all";
}

function parseVenue(raw: string | undefined): TerminalVenue {
  return raw === "jupiter" || raw === "predict" || raw === "kash"
    ? raw
    : "polymarket";
}

/** Map Polymarket conditionIds to the other venues that list the same contract. */
async function loadAlsoOn(): Promise<AlsoOnMap> {
  const [jup, mirrors] = await Promise.all([
    listJupiterMarkets({ limit: 40 }),
    listMirroredMarkets(),
  ]);
  const map: AlsoOnMap = {};
  const add = (id: string | null | undefined, venue: string) => {
    const key = id?.toLowerCase();
    if (!key) return;
    map[key] = [...new Set([...(map[key] ?? []), venue])];
  };
  for (const m of jup) if (m.provider === "polymarket") add(m.conditionId, "jupiter");
  for (const m of mirrors) add(m.condition_id, "predict");
  return map;
}

async function MarketsMeta({
  category,
}: {
  category: MarketCategory | "all";
}) {
  try {
    const page = await loadFirstPage(category);
    const groups = Array.isArray(page.groups) ? page.groups : [];
    const marketCount = groups.reduce(
      (n, g) => n + (Array.isArray(g.markets) ? g.markets.length : 0),
      0
    );
    return (
      <p className="min-w-40 font-mono text-xs text-muted-foreground">
        {groups.length} events · {marketCount} outcomes
      </p>
    );
  } catch {
    return (
      <p className="min-w-40 font-mono text-xs text-transparent" aria-hidden>
        0 events · 0 outcomes
      </p>
    );
  }
}

async function MarketsResults({
  category,
}: {
  category: MarketCategory | "all";
}) {
  try {
    const [page, alsoOn] = await Promise.all([
      loadFirstPage(category),
      loadAlsoOn().catch(() => ({})),
    ]);
    const groups = Array.isArray(page.groups) ? page.groups : [];
    return (
      <MarketsInfinite
        key={category}
        initialGroups={groups}
        initialOffset={page.nextOffset}
        initialHasMore={page.hasMore}
        category={category}
        alsoOn={alsoOn}
        preferLive
      />
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to load markets";
    return <p className="px-4 py-10 text-sm text-down md:px-6">{message}</p>;
  }
}

async function JupiterResults({ category }: { category: MarketCategory | "all" }) {
  const jupCategory =
    category === "sport" ? "sports" : category === "economy" ? "economics" : category;
  const markets = await listJupiterMarkets({ category: jupCategory, limit: 30 });
  return (
    <VenueMarketList
      markets={markets.map(jupiterToVenue)}
      empty="No Jupiter markets for this filter right now."
    />
  );
}

/** Venue strip PREDICT tab — markets launched from Create / Launch on Solana. */
async function PredictResults({ query }: { query?: string }) {
  const q = (query ?? "").trim().toLowerCase();
  const mirrors = await listMirroredMarkets();
  const filtered = mirrors.filter((m) => {
    if (!q) return true;
    return m.headline.toLowerCase().includes(q);
  });
  const live = await getPmAmmMarkets(filtered.map((m) => m.market_pda));
  const rows: VenueMarket[] = filtered.map((m) => {
    const onchain = live.get(m.market_pda);
    if (onchain) return pmAmmToVenue(onchain, m);
    return {
      venue: "predict",
      id: m.market_pda,
      title: m.headline,
      subtitle: m.resolved
        ? `Resolved ${m.outcome?.toUpperCase() ?? ""}`
        : "Mirrored from Polymarket · devnet",
      category: "crypto",
      yesPrice: m.initial_price_bps / 10_000,
      noPrice: 1 - m.initial_price_bps / 10_000,
      change1h: null,
      volume24h: null,
      endsAt: m.end_at,
      href: predictHref(m.market_pda),
      externalUrl: null,
      alsoOn: ["polymarket"],
      conditionId: m.condition_id,
    };
  });
  return (
    <VenueMarketList
      markets={rows}
      empty={
        q
          ? `No markets match “${query?.trim()}”.`
          : "No staged markets on this venue yet. Draft from Create market."
      }
    />
  );
}

async function JupiterSearchResults({ query }: { query: string }) {
  const q = query.trim();
  const markets =
    q.length >= 2
      ? await searchJupiterMarkets(q, 40)
      : (await listJupiterMarkets({ limit: 40 })).filter((m) =>
          m.title.toLowerCase().includes(q.toLowerCase())
        );
  return (
    <VenueMarketList
      markets={markets.map(jupiterToVenue)}
      empty={`No Jupiter markets match “${q}”.`}
    />
  );
}

async function KashResults({ category }: { category: MarketCategory | "all" }) {
  const kashCategory =
    category === "sport"
      ? "football"
      : category === "economy"
        ? "business"
        : category === "all"
          ? undefined
          : category;
  const markets = await listKashMarkets({
    limit: 40,
    category: kashCategory,
  });
  return (
    <VenueMarketList
      markets={markets.map(kashToVenue)}
      empty="No Kash markets for this filter right now."
    />
  );
}

async function KashSearchResults({ query }: { query: string }) {
  const q = query.trim();
  const markets = await searchKashMarkets(q, 40);
  return (
    <VenueMarketList
      markets={markets.map(kashToVenue)}
      empty={`No Kash markets match “${q}”.`}
    />
  );
}

export default async function MarketsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string; venue?: string }>;
}) {
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const searching = q.length >= 1;
  const category = parseCategory(params.category);
  const venue = parseVenue(params.venue);

  return (
    <div className="flex flex-col">
      <div className="border-b border-border px-4 py-4 md:px-6">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              {searching ? (
                <>
                  Search{" "}
                  <span className="font-normal text-muted-foreground">
                    “{q}”
                  </span>
                </>
              ) : (
                "Markets"
              )}
            </h1>
            <p className="text-xs text-muted-foreground">
              Discover prediction markets across venues
            </p>
          </div>
          {searching ? (
            <p className="min-w-40 font-mono text-xs text-muted-foreground">
              Open markets · {VENUE_NAMES[venue]}
            </p>
          ) : venue === "polymarket" ? (
            <Suspense
              fallback={
                <p
                  className="min-w-40 font-mono text-xs text-transparent"
                  aria-hidden
                >
                  0 events · 0 outcomes
                </p>
              }
            >
              <MarketsMeta category={category} />
            </Suspense>
          ) : null}
        </div>
        <div className="mt-3">
          <Suspense fallback={null}>
            <VenueStrip active={venue} />
          </Suspense>
        </div>
        {venue !== "predict" ? (
          <div className="mt-3">
            <IntelFilters
              category={category}
              searchActive={searching}
              venue={venue}
            />
          </div>
        ) : null}
      </div>
      {searching && venue === "polymarket" ? (
        <SearchMarketsInfinite key={`poly-${q}`} query={q} />
      ) : searching && venue === "jupiter" ? (
        <Suspense key={`jup-q-${q}`} fallback={<MarketsSkeleton />}>
          <JupiterSearchResults query={q} />
        </Suspense>
      ) : searching && venue === "kash" ? (
        <Suspense key={`kash-q-${q}`} fallback={<MarketsSkeleton />}>
          <KashSearchResults query={q} />
        </Suspense>
      ) : searching && venue === "predict" ? (
        <Suspense key={`pred-q-${q}`} fallback={<MarketsSkeleton />}>
          <PredictResults query={q} />
        </Suspense>
      ) : venue === "jupiter" ? (
        <Suspense key={`jup-${category}`} fallback={<MarketsSkeleton />}>
          <JupiterResults category={category} />
        </Suspense>
      ) : venue === "kash" ? (
        <Suspense key={`kash-${category}`} fallback={<MarketsSkeleton />}>
          <KashResults category={category} />
        </Suspense>
      ) : venue === "predict" ? (
        <Suspense fallback={<MarketsSkeleton />}>
          <PredictResults />
        </Suspense>
      ) : (
        <Suspense fallback={<MarketsSkeleton />}>
          <MarketsResults category={category} />
        </Suspense>
      )}
    </div>
  );
}
