"use client";

import Link from "next/link";
import { useState } from "react";
import { Clock } from "lucide-react";
import { VENUE_NAMES } from "@/components/venues/venue-logo";
import { categoryLabel } from "@/lib/classify-category";
import { formatEndsIn } from "@/lib/format-market-time";
import { cn } from "@/lib/utils";
import type { VenueMarket } from "@/types/market";

function cents(p: number | null) {
  if (p == null || !Number.isFinite(p)) return "—";
  return `${(p * 100).toFixed(p < 0.1 || p > 0.9 ? 1 : 0)}¢`;
}

function vol(v: number | null) {
  if (v == null || !Number.isFinite(v) || v <= 0) return "—";
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return v.toFixed(0);
}

const COL = "md:grid-cols-[minmax(0,1fr)_96px_minmax(8rem,10rem)_64px_64px_72px_64px]";

type VenueEventGroup = {
  key: string;
  title: string;
  markets: VenueMarket[];
};

function groupMarkets(markets: VenueMarket[]): VenueEventGroup[] {
  const map = new Map<string, VenueEventGroup>();
  for (const m of markets) {
    const key = m.eventId?.trim() || m.id;
    const title = m.eventTitle?.trim() || m.title;
    const existing = map.get(key);
    if (existing) {
      existing.markets.push(m);
      continue;
    }
    map.set(key, { key, title, markets: [m] });
  }
  return [...map.values()];
}

function MarketLinkRow({ m }: { m: VenueMarket }) {
  const internal = m.href.startsWith("/");
  const ends = formatEndsIn(m.endsAt, Date.now(), { stillOpen: true });
  const venues = [m.venue, ...m.alsoOn].map((v) => VENUE_NAMES[v]).join(" / ");
  const label = m.legTitle || m.title;
  const row = (
    <>
      <div className="min-w-0">
        <p className="truncate text-sm tracking-tight">{label}</p>
        <p className="truncate font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
          {venues}
          {m.subtitle ? ` · ${m.subtitle}` : ""}
        </p>
      </div>
      <p className="hidden font-mono text-[11px] uppercase tracking-wide text-muted-foreground md:block">
        {categoryLabel(m.category)}
      </p>
      <p className="hidden items-center gap-1 truncate font-mono text-[10px] text-muted-foreground md:flex">
        <Clock className="size-3 shrink-0 opacity-70" aria-hidden />
        {ends ?? "—"}
      </p>
      <p className="font-mono text-sm tabular-nums text-up md:text-right">{cents(m.yesPrice)}</p>
      <p className="font-mono text-sm tabular-nums text-down md:text-right">{cents(m.noPrice)}</p>
      <p className="font-mono text-xs tabular-nums text-muted-foreground md:text-right">
        {vol(m.volume24h)}
      </p>
      <p className="font-mono text-[11px] uppercase tracking-wide text-signal md:text-right">
        {internal ? "Open →" : "Venue ↗"}
      </p>
    </>
  );
  const className = cn(
    "grid grid-cols-1 gap-1.5 px-4 py-2.5 transition-colors hover:bg-muted/50 md:items-center md:gap-3 md:px-6 md:pl-10",
    COL
  );
  return internal ? (
    <Link href={m.href} className={className}>
      {row}
    </Link>
  ) : (
    <a href={m.href} target="_blank" rel="noopener noreferrer" className={className}>
      {row}
    </a>
  );
}

function GroupedEvent({ group }: { group: VenueEventGroup }) {
  const multi = group.markets.length > 1;
  const [open, setOpen] = useState(false);
  const lead = group.markets[0]!;
  const ends = formatEndsIn(lead.endsAt, Date.now(), { stillOpen: true });
  const volume = group.markets.reduce((s, m) => s + (m.volume24h ?? 0), 0);
  const preview = group.markets
    .slice(0, 4)
    .map((m) => m.legTitle || m.title)
    .join(" · ");

  if (!multi) {
    const m = lead;
    const internal = m.href.startsWith("/");
    const venues = [m.venue, ...m.alsoOn].map((v) => VENUE_NAMES[v]).join(" / ");
    const row = (
      <>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium tracking-tight">{group.title}</p>
          <p className="truncate font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
            {venues}
            {m.subtitle ? ` · ${m.subtitle}` : ""}
          </p>
        </div>
        <p className="hidden font-mono text-[11px] uppercase tracking-wide text-muted-foreground md:block">
          {categoryLabel(m.category)}
        </p>
        <p className="hidden items-center gap-1 truncate font-mono text-[10px] text-muted-foreground md:flex">
          <Clock className="size-3 shrink-0 opacity-70" aria-hidden />
          {ends ?? "—"}
        </p>
        <p className="font-mono text-sm tabular-nums text-up md:text-right">{cents(m.yesPrice)}</p>
        <p className="font-mono text-sm tabular-nums text-down md:text-right">{cents(m.noPrice)}</p>
        <p className="font-mono text-xs tabular-nums text-muted-foreground md:text-right">
          {vol(m.volume24h)}
        </p>
        <p className="font-mono text-[11px] uppercase tracking-wide text-signal md:text-right">
          {internal ? "Open →" : "Venue ↗"}
        </p>
      </>
    );
    const className = cn(
      "grid grid-cols-1 gap-1.5 px-4 py-3 transition-colors hover:bg-muted/50 md:items-center md:gap-3 md:px-6",
      COL
    );
    return (
      <li className="border-b border-border">
        {internal ? (
          <Link href={m.href} className={className}>
            {row}
          </Link>
        ) : (
          <a href={m.href} target="_blank" rel="noopener noreferrer" className={className}>
            {row}
          </a>
        )}
      </li>
    );
  }

  return (
    <li className="border-b border-border">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "grid w-full grid-cols-1 gap-1.5 px-4 py-3 text-left transition-colors hover:bg-muted/40 md:items-center md:gap-3 md:px-6",
          COL
        )}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight">
            <span className="mr-2 font-mono text-[10px] text-muted-foreground">
              {open ? "▼" : "▶"}
            </span>
            {group.title}
          </p>
          <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
            {group.markets.length} markets
            {ends ? (
              <span className="normal-case tracking-normal"> · {ends}</span>
            ) : null}
          </p>
          {!open ? (
            <p className="mt-1 truncate text-[11px] text-muted-foreground">{preview}</p>
          ) : null}
        </div>
        <p className="hidden font-mono text-[11px] uppercase tracking-wide text-muted-foreground md:block">
          {categoryLabel(lead.category)}
        </p>
        <p className="hidden md:block" />
        <p className="hidden md:block" />
        <p className="hidden md:block" />
        <p className="font-mono text-xs tabular-nums text-muted-foreground md:text-right">
          {vol(volume || null)}
        </p>
        <p className="font-mono text-[11px] uppercase tracking-wide text-signal md:text-right">
          {open ? "Hide" : "Expand"}
        </p>
      </button>
      {open ? (
        <ul className="divide-y divide-border/70 border-t border-border/70 bg-muted/20">
          {group.markets.map((m) => (
            <li key={`${m.venue}:${m.id}`}>
              <MarketLinkRow m={m} />
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function VenueMarketList({
  markets,
  empty,
}: {
  markets: VenueMarket[];
  empty: string;
}) {
  if (markets.length === 0) {
    return <p className="px-4 py-10 text-sm text-muted-foreground md:px-6">{empty}</p>;
  }
  const groups = groupMarkets(markets);
  return (
    <div className="w-full">
      <div
        className={cn(
          "sticky top-0 z-10 hidden border-b border-border bg-card/95 px-4 py-2 font-mono text-[10px] uppercase tracking-wide text-muted-foreground backdrop-blur-sm md:grid md:gap-3 md:px-6",
          COL
        )}
      >
        <span>Event / market</span>
        <span>Category</span>
        <span>Ends</span>
        <span className="text-right">Yes</span>
        <span className="text-right">No</span>
        <span className="text-right">Vol</span>
        <span className="text-right">Open</span>
      </div>
      <ul>
        {groups.map((g) => (
          <GroupedEvent key={g.key} group={g} />
        ))}
      </ul>
    </div>
  );
}
