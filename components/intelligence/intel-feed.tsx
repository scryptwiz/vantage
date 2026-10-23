"use client";

import Link from "next/link";
import { useState } from "react";
import { categoryLabel } from "@/lib/classify-category";
import { formatMarketDateShort } from "@/lib/format-market-time";
import type { LiveMarketCase, MarketEventGroup } from "@/lib/intel-live";
import { cn } from "@/lib/utils";

function pct(price: number | null): string {
  if (price === null || Number.isNaN(price)) return "—";
  return `${Math.round(price * 100)}¢`;
}

function formatVol(volume: number | null): string {
  if (volume == null || !Number.isFinite(volume) || volume <= 0) return "—";
  if (volume >= 1_000_000) return `${(volume / 1_000_000).toFixed(1)}M`;
  if (volume >= 1_000) return `${(volume / 1_000).toFixed(1)}K`;
  return volume.toFixed(0);
}

function marketHref(item: LiveMarketCase, eventSlug?: string | null): string {
  const base = `/intelligence/${encodeURIComponent(item.id)}`;
  const slug = (eventSlug ?? item.event_slug)?.trim();
  if (!slug) return base;
  return `${base}?event=${encodeURIComponent(slug)}`;
}

function windowLine(item: LiveMarketCase): string | null {
  const start = formatMarketDateShort(item.start_at);
  const end = formatMarketDateShort(item.end_at);
  if (start && end) return `${start} → ${end}`;
  if (start) return `From ${start}`;
  if (end) return `Ends ${end}`;
  return null;
}

const COL =
  "md:grid-cols-[minmax(0,1fr)_96px_minmax(9rem,11rem)_64px_64px_72px_64px]";

function SubMarketRow({
  item,
  eventSlug,
}: {
  item: LiveMarketCase;
  eventSlug?: string | null;
}) {
  const label = item.group_item_title || item.headline;
  const window = windowLine(item);
  return (
    <Link
      href={marketHref(item, eventSlug)}
      className={cn(
        "grid grid-cols-1 gap-1.5 px-4 py-2.5 transition-colors hover:bg-muted/50 md:items-center md:gap-3 md:px-6 md:pl-10",
        COL
      )}
    >
      <div className="min-w-0">
        <p className="truncate text-sm tracking-tight text-foreground">{label}</p>
        {window ? (
          <p className="mt-0.5 font-mono text-[10px] text-muted-foreground md:hidden">
            {window}
          </p>
        ) : null}
      </div>
      <p className="hidden md:block" aria-hidden />
      <p className="hidden truncate font-mono text-[10px] tabular-nums text-muted-foreground md:block">
        {window ?? "—"}
      </p>
      <p className="font-mono text-sm tabular-nums text-up md:text-right">
        <span className="mr-2 text-[10px] uppercase text-muted-foreground md:hidden">
          Yes
        </span>
        {pct(item.yes_price)}
      </p>
      <p className="font-mono text-sm tabular-nums text-down md:text-right">
        <span className="mr-2 text-[10px] uppercase text-muted-foreground md:hidden">
          No
        </span>
        {pct(item.no_price)}
      </p>
      <p className="hidden md:block" aria-hidden />
      <p className="font-mono text-[11px] uppercase tracking-wide text-signal md:text-right">
        Open →
      </p>
    </Link>
  );
}

function EventGroup({ group }: { group: MarketEventGroup }) {
  const markets = Array.isArray(group.markets) ? group.markets : [];
  const multi = markets.length > 1;
  const [open, setOpen] = useState(false);

  if (markets.length === 0) return null;

  if (!multi) {
    const only = markets[0]!;
    const window = windowLine(only);
    return (
      <li className="border-b border-border">
        <Link
          href={marketHref(only, group.event_slug)}
          className={cn(
            "grid grid-cols-1 gap-2 px-4 py-3.5 transition-colors hover:bg-muted/50 md:items-center md:gap-3 md:px-6",
            COL
          )}
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium tracking-tight">
              {group.event_title}
            </p>
            {window ? (
              <p className="mt-0.5 font-mono text-[10px] text-muted-foreground md:hidden">
                {window}
              </p>
            ) : null}
          </div>
          <p className="hidden font-mono text-[11px] uppercase tracking-wide text-muted-foreground md:block">
            {categoryLabel(group.category)}
          </p>
          <p className="hidden truncate font-mono text-[10px] tabular-nums text-muted-foreground md:block">
            {window ?? "—"}
          </p>
          <p className="font-mono text-sm tabular-nums text-up md:text-right">
            {pct(only.yes_price)}
          </p>
          <p className="font-mono text-sm tabular-nums text-down md:text-right">
            {pct(only.no_price)}
          </p>
          <p className="font-mono text-xs tabular-nums text-muted-foreground md:text-right">
            {formatVol(group.volume_24h)}
          </p>
          <p className="font-mono text-[11px] uppercase tracking-wide text-signal md:text-right">
            Open →
          </p>
        </Link>
      </li>
    );
  }

  const firstWindow = windowLine(markets[0]!);

  return (
    <li className="border-b border-border">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "grid w-full grid-cols-1 gap-2 px-4 py-3.5 text-left transition-colors hover:bg-muted/40 md:items-center md:gap-3 md:px-6",
          COL
        )}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight">
            <span className="mr-2 font-mono text-[10px] text-muted-foreground">
              {open ? "▼" : "▶"}
            </span>
            {group.event_title}
          </p>
          <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
            {markets.length} outcomes
            {firstWindow ? ` · ${firstWindow}` : ""}
          </p>
        </div>
        <p className="hidden font-mono text-[11px] uppercase tracking-wide text-muted-foreground md:block">
          {categoryLabel(group.category)}
        </p>
        <p className="hidden truncate font-mono text-[10px] tabular-nums text-muted-foreground md:block">
          {firstWindow ?? "—"}
        </p>
        <p className="hidden md:block" />
        <p className="hidden md:block" />
        <p className="font-mono text-xs tabular-nums text-muted-foreground md:text-right">
          {formatVol(group.volume_24h)}
        </p>
        <p className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground md:text-right">
          {open ? "Hide" : "Expand"}
        </p>
      </button>
      {open ? (
        <ul className="divide-y divide-border/70 border-t border-border/70 bg-muted/20">
          {markets.map((m) => (
            <li key={m.id}>
              <SubMarketRow item={m} eventSlug={group.event_slug} />
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function IntelFeed({
  groups,
  cases,
}: {
  groups?: MarketEventGroup[] | null;
  /** @deprecated prefer groups — kept for flat fallback */
  cases?: LiveMarketCase[] | null;
}) {
  let resolved: MarketEventGroup[] = [];

  if (Array.isArray(groups) && groups.length > 0) {
    resolved = groups.filter(
      (g): g is MarketEventGroup =>
        !!g && Array.isArray(g.markets) && g.markets.length > 0
    );
  } else if (Array.isArray(cases) && cases.length > 0) {
    const acc: Record<string, MarketEventGroup> = {};
    for (const m of cases) {
      if (!m?.id) continue;
      const key = m.event_id ?? m.id;
      if (!acc[key]) {
        acc[key] = {
          event_id: key,
          event_title: m.event_title ?? m.headline,
          event_slug: m.event_slug,
          polymarket_url: m.polymarket_url,
          category: m.category,
          volume_24h: m.volume_24h,
          markets: [],
        };
      }
      acc[key]!.markets.push(m);
    }
    resolved = Object.values(acc);
  }

  if (resolved.length === 0) {
    return (
      <p className="px-4 py-10 text-sm text-muted-foreground md:px-6">
        No markets yet.
      </p>
    );
  }

  return (
    <div className="w-full">
      <div
        className={cn(
          "sticky top-0 z-10 hidden border-b border-border bg-card/95 px-4 py-2 font-mono text-[10px] uppercase tracking-wide text-muted-foreground backdrop-blur-sm md:grid md:gap-3 md:px-6",
          COL
        )}
      >
        <span>Event / outcome</span>
        <span>Category</span>
        <span>Window</span>
        <span className="text-right">Yes</span>
        <span className="text-right">No</span>
        <span className="text-right">Vol 24h</span>
        <span className="text-right">Trade</span>
      </div>
      <ul>
        {resolved.map((g) => (
          <EventGroup key={g.event_id} group={g} />
        ))}
      </ul>
    </div>
  );
}
