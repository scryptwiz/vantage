import { cache, Suspense } from "react";
import { IntelFilters } from "@/components/intelligence/intel-filters";
import { MarketsInfinite } from "@/components/intelligence/markets-infinite";
import { MarketsSkeleton } from "@/components/intelligence/markets-skeleton";
import { SearchMarketsInfinite } from "@/components/intelligence/search-markets-infinite";
import {
  MARKET_CATEGORIES,
  type MarketCategory,
} from "@/lib/classify-category";
import { loadMarketsPageLive } from "@/lib/markets-feed";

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
    const page = await loadFirstPage(category);
    const groups = Array.isArray(page.groups) ? page.groups : [];
    return (
      <MarketsInfinite
        key={category}
        initialGroups={groups}
        initialOffset={page.nextOffset}
        initialHasMore={page.hasMore}
        category={category}
        preferLive
      />
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to load markets";
    return <p className="px-4 py-10 text-sm text-down md:px-6">{message}</p>;
  }
}

export default async function MarketsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const searching = q.length >= 1;
  const category = parseCategory(params.category);

  return (
    <div className="flex flex-col">
      <div className="border-b border-border px-4 py-4 md:px-6">
        <div className="flex items-baseline justify-between gap-3">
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
          {searching ? (
            <p className="min-w-40 font-mono text-xs text-muted-foreground">
              Open markets · Polymarket
            </p>
          ) : (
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
          )}
        </div>
        <div className="mt-3">
          <IntelFilters category={category} searchActive={searching} />
        </div>
      </div>
      {searching ? (
        <SearchMarketsInfinite key={q} query={q} />
      ) : (
        <Suspense fallback={<MarketsSkeleton />}>
          <MarketsResults category={category} />
        </Suspense>
      )}
    </div>
  );
}
