"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { IntelFeed, type AlsoOnMap } from "@/components/intelligence/intel-feed";
import type { MarketEventGroup } from "@/lib/intel-live";

const PAGE_SIZE = 12;

type PageResponse = {
  ok?: boolean;
  groups?: MarketEventGroup[];
  nextOffset?: number;
  hasMore?: boolean;
  error?: string;
};

export function MarketsInfinite({
  initialGroups,
  initialOffset,
  initialHasMore,
  category,
  alsoOn,
}: {
  initialGroups: MarketEventGroup[];
  initialOffset: number;
  initialHasMore: boolean;
  category: string;
  preferLive?: boolean;
  alsoOn?: AlsoOnMap;
}) {
  // Parent remounts via key={category} when filters change — no prop-sync effect.
  const safeInitial = Array.isArray(initialGroups) ? initialGroups : [];
  const [groups, setGroups] = useState<MarketEventGroup[]>(safeInitial);
  const [offset, setOffset] = useState(initialOffset);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const loadingRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const seenEvents = useRef(
    new Set(safeInitial.map((g) => g.event_id).filter(Boolean))
  );

  const loadMore = useCallback(() => {
    if (loadingRef.current || pending || !hasMore) return;
    loadingRef.current = true;

    startTransition(async () => {
      try {
        const qs = new URLSearchParams({
          offset: String(offset),
          limit: String(PAGE_SIZE),
        });
        if (category !== "all") qs.set("category", category);

        const res = await fetch(`/api/markets?${qs}`);
        const data = (await res.json()) as PageResponse;
        if (!res.ok || !data.ok) {
          setError(data.error ?? "Failed to load more markets");
          setHasMore(false);
          return;
        }

        const next = data.groups ?? [];
        const fresh = next.filter((g) => {
          if (seenEvents.current.has(g.event_id)) return false;
          seenEvents.current.add(g.event_id);
          return true;
        });
        if (fresh.length) {
          setGroups((prev) => [...prev, ...fresh]);
        }
        setOffset(data.nextOffset ?? offset + next.length);
        setHasMore(Boolean(data.hasMore && next.length > 0));
        setError(null);
      } catch {
        setError("Failed to load more markets");
      } finally {
        loadingRef.current = false;
      }
    });
  }, [category, hasMore, offset, pending]);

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

  return (
    <div className="flex flex-col">
      <IntelFeed groups={list} alsoOn={alsoOn} />
      <div
        ref={sentinelRef}
        className="flex items-center justify-center px-4 py-8 md:px-6"
      >
        {error ? (
          <p className="text-sm text-down">{error}</p>
        ) : hasMore || pending ? (
          <p className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            {pending ? "Loading events…" : "Scroll for more"}
          </p>
        ) : (
          <p className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            End of list · {list.length} events · {marketCount} outcomes
          </p>
        )}
      </div>
    </div>
  );
}
