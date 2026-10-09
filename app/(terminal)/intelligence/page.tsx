import { Suspense } from "react";
import { IntelFilters } from "@/components/intelligence/intel-filters";
import { MarketsInfinite } from "@/components/intelligence/markets-infinite";
import {
  MARKET_CATEGORIES,
  type MarketCategory,
} from "@/lib/classify-category";
import { loadMarketsPageLive } from "@/lib/markets-feed";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 12;

function parseCategory(raw: string | undefined): MarketCategory | "all" {
  if (raw && (MARKET_CATEGORIES as string[]).includes(raw)) {
    return raw as MarketCategory;
  }
  return "all";
}

export default async function MarketsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const params = await searchParams;
  const category = parseCategory(params.category);

  let page = {
    groups: [] as Awaited<ReturnType<typeof loadMarketsPageLive>>["groups"],
    markets: [] as Awaited<ReturnType<typeof loadMarketsPageLive>>["markets"],
    nextOffset: 0,
    hasMore: false,
    fetched: 0,
  };
  let error: string | null = null;

  try {
    page = await loadMarketsPageLive({
      offset: 0,
      limit: PAGE_SIZE,
      category,
    });
  } catch (e) {
    error = e instanceof Error ? e.message : "Failed to load markets";
  }

  const groups = Array.isArray(page.groups) ? page.groups : [];
  const marketCount = groups.reduce(
    (n, g) => n + (Array.isArray(g.markets) ? g.markets.length : 0),
    0
  );

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-3 border-b border-border px-4 py-4 md:flex-row md:items-center md:justify-between md:px-6">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Markets</h1>
        </div>
        <div className="flex flex-col items-start gap-2 md:items-end">
          <Suspense fallback={null}>
            <IntelFilters />
          </Suspense>
          <p className="font-mono text-xs text-muted-foreground">
            {groups.length} events · {marketCount} outcomes
          </p>
        </div>
      </div>
      {error ? (
        <p className="px-4 py-10 text-sm text-down md:px-6">{error}</p>
      ) : (
        <MarketsInfinite
          key={category}
          initialGroups={groups}
          initialOffset={page.nextOffset}
          initialHasMore={page.hasMore}
          category={category}
          preferLive
        />
      )}
    </div>
  );
}
