"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { IntelFeed } from "@/components/intelligence/intel-feed";
import type { MarketEventGroup } from "@/lib/intel-live";

const PAGE_SIZE = 20;

type SearchPageResponse = {
  ok?: boolean;
  groups?: MarketEventGroup[];
  hasMore?: boolean;
  totalResults?: number;
  page?: number;
  error?: string;
};

export function SearchMarketsInfinite({ query }: { query: string }) {
  const q = query.trim();
  const [groups, setGroups] = useState<MarketEventGroup[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [totalResults, setTotalResults] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [pending, startTransition] = useTransition();
  const loadingRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const seenEvents = useRef(new Set<string>());

  const fetchPage = useCallback(
    async (nextPage: number, mode: "replace" | "append") => {
      const qs = new URLSearchParams({
        q,
        page: String(nextPage),
        limit: String(PAGE_SIZE),
      });
      const res = await fetch(`/api/markets/search?${qs}`);
      const data = (await res.json()) as SearchPageResponse;
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? "Search failed");
      }
      const next = Array.isArray(data.groups) ? data.groups : [];
      setHasMore(Boolean(data.hasMore));
      setTotalResults(Number(data.totalResults) || 0);
      setPage(Number(data.page) || nextPage);

      if (mode === "replace") {
        seenEvents.current = new Set(
          next.map((g) => g.event_id).filter(Boolean)
        );
        setGroups(next);
        return;
      }

      const fresh = next.filter((g) => {
        if (seenEvents.current.has(g.event_id)) return false;
        seenEvents.current.add(g.event_id);
        return true;
      });
      if (fresh.length) setGroups((prev) => [...prev, ...fresh]);
    },
    [q]
  );

  useEffect(() => {
    let cancelled = false;
    setBooting(true);
    setError(null);
    setGroups([]);
    setPage(1);
    setHasMore(false);
    seenEvents.current = new Set();

    startTransition(async () => {
      try {
        await fetchPage(1, "replace");
        if (!cancelled) setError(null);
      } catch {
        if (!cancelled) {
          setGroups([]);
          setError("Search failed");
        }
      } finally {
        if (!cancelled) setBooting(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [fetchPage]);

  const loadMore = useCallback(() => {
    if (loadingRef.current || pending || booting || !hasMore || !q) return;
    loadingRef.current = true;
    startTransition(async () => {
      try {
        await fetchPage(page + 1, "append");
        setError(null);
      } catch {
        setError("Failed to load more");
      } finally {
        loadingRef.current = false;
      }
    });
  }, [booting, fetchPage, hasMore, page, pending, q]);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore) return;

    let observer: IntersectionObserver | null = null;
    const start = () => {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) loadMore();
        },
        { root: null, rootMargin: "160px 0px", threshold: 0 }
      );
      observer.observe(node);
    };

    const idleId = window.requestIdleCallback?.(start, { timeout: 1200 });
    const timeoutId = idleId == null ? window.setTimeout(start, 400) : null;

    return () => {
      if (idleId != null) window.cancelIdleCallback(idleId);
      if (timeoutId != null) window.clearTimeout(timeoutId);
      observer?.disconnect();
    };
  }, [hasMore, loadMore]);

  const list = Array.isArray(groups) ? groups : [];
  const marketCount = list.reduce(
    (n, g) => n + (Array.isArray(g.markets) ? g.markets.length : 0),
    0
  );

  if (booting && list.length === 0) {
    return (
      <p className="px-4 py-10 font-mono text-sm text-muted-foreground md:px-6">
        Searching Polymarket for “{q}”…
      </p>
    );
  }

  if (error && list.length === 0) {
    return <p className="px-4 py-10 text-sm text-down md:px-6">{error}</p>;
  }

  if (list.length === 0) {
    return (
      <p className="px-4 py-10 text-sm text-muted-foreground md:px-6">
        No open markets for “{q}”.
      </p>
    );
  }

  return (
    <div className="flex flex-col">
      <IntelFeed groups={list} />
      <div
        ref={sentinelRef}
        className="flex items-center justify-center px-4 py-8 md:px-6"
      >
        {error ? (
          <p className="text-sm text-down">{error}</p>
        ) : hasMore || pending ? (
          <p className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            {pending ? "Loading more…" : "Scroll for more"}
          </p>
        ) : (
          <p className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            End of search · {list.length} events · {marketCount} outcomes
            {totalResults > 0 ? ` · ${totalResults.toLocaleString()} total` : ""}
          </p>
        )}
      </div>
    </div>
  );
}
