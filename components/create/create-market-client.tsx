"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { Clock } from "lucide-react";
import { LaunchMarketModal } from "@/components/create/launch-market-modal";
import type { CreateMarketCandidate } from "@/components/create/types";
import { Input } from "@/components/ui/input";
import { categoryLabel } from "@/lib/classify-category";
import { formatEndsIn } from "@/lib/format-market-time";
import type { LiveMarketCase, MarketEventGroup } from "@/lib/intel-live";
import { cn } from "@/lib/utils";

export type { CreateMarketCandidate };

function toCandidate(m: LiveMarketCase): CreateMarketCandidate {
  const title =
    m.group_item_title && m.event_title ? m.group_item_title : m.headline;
  return {
    conditionId: m.id,
    title,
    eventTitle: m.event_title,
    eventSlug: m.event_slug,
    summary: m.summary,
    category: m.category,
    yesPrice: m.yes_price,
    noPrice: m.no_price,
    volume24h: m.volume_24h,
    endAt: m.end_at,
    polymarketUrl: m.polymarket_url,
    closed: m.closed,
  };
}

function openMarkets(group: MarketEventGroup): LiveMarketCase[] {
  return (group.markets ?? []).filter((m) => m?.id && !m.closed);
}

function filterGroups(groups: MarketEventGroup[]): MarketEventGroup[] {
  return groups
    .map((g) => ({
      ...g,
      markets: openMarkets(g),
    }))
    .filter((g) => g.markets.length > 0);
}

function cents(p: number | null) {
  if (p == null || !Number.isFinite(p)) return "—";
  return `${(p * 100).toFixed(p < 0.1 || p > 0.9 ? 1 : 0)}¢`;
}

function formatVol(volume: number | null): string {
  if (volume == null || !Number.isFinite(volume) || volume <= 0) return "—";
  if (volume >= 1_000_000) return `${(volume / 1_000_000).toFixed(1)}M`;
  if (volume >= 1_000) return `${(volume / 1_000).toFixed(1)}K`;
  return volume.toFixed(0);
}

function EndsInCell({ label }: { label: string | null }) {
  if (!label) {
    return (
      <p className="hidden truncate font-mono text-[10px] text-muted-foreground md:block">
        —
      </p>
    );
  }
  return (
    <p className="flex items-center gap-1 truncate text-[11px] text-muted-foreground md:font-mono md:text-[10px]">
      <Clock className="size-3 shrink-0 opacity-70" aria-hidden />
      <span className="truncate">{label}</span>
    </p>
  );
}

const COL =
  "md:grid-cols-[minmax(0,1fr)_96px_minmax(9rem,11rem)_64px_64px_72px_7.5rem]";

function CreateButton({
  live,
  onClick,
  className,
}: {
  live?: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn(
        "shrink-0 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wide transition-colors",
        live
          ? "border border-signal/50 text-signal hover:bg-signal/10"
          : "bg-signal text-signal-foreground hover:opacity-90",
        className
      )}
    >
      {live ? "View / Launch" : "Create market"}
    </button>
  );
}

function SubMarketRow({
  item,
  live,
  onCreate,
}: {
  item: LiveMarketCase;
  live?: string;
  onCreate: (m: LiveMarketCase) => void;
}) {
  const label = item.group_item_title || item.headline;
  const ends = formatEndsIn(item.end_at, Date.now(), { stillOpen: true });
  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-1.5 px-4 py-2.5 md:items-center md:gap-3 md:px-6 md:pl-10",
        COL
      )}
    >
      <div className="min-w-0">
        <p className="truncate text-sm tracking-tight text-foreground">{label}</p>
        {ends ? (
          <div className="mt-0.5 md:hidden">
            <EndsInCell label={ends} />
          </div>
        ) : null}
      </div>
      <p className="hidden md:block" aria-hidden />
      <div className="hidden md:block">
        <EndsInCell label={ends} />
      </div>
      <p className="font-mono text-sm tabular-nums text-up md:text-right">
        {cents(item.yes_price)}
      </p>
      <p className="font-mono text-sm tabular-nums text-down md:text-right">
        {cents(item.no_price)}
      </p>
      <p className="hidden md:block" aria-hidden />
      <div className="flex md:justify-end">
        <CreateButton live={Boolean(live)} onClick={() => onCreate(item)} />
      </div>
    </div>
  );
}

function EventGroup({
  group,
  mirrors,
  onCreate,
}: {
  group: MarketEventGroup;
  mirrors: Record<string, string>;
  onCreate: (m: LiveMarketCase) => void;
}) {
  const markets = openMarkets(group);
  const multi = markets.length > 1;
  const [expanded, setExpanded] = useState(false);

  if (markets.length === 0) return null;

  if (!multi) {
    const only = markets[0]!;
    const ends = formatEndsIn(only.end_at, Date.now(), { stillOpen: true });
    const live = mirrors[only.id.toLowerCase()];
    return (
      <li className="border-b border-border">
        <div
          className={cn(
            "grid grid-cols-1 gap-2 px-4 py-3.5 md:items-center md:gap-3 md:px-6",
            COL
          )}
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-medium tracking-tight">
              {group.event_title}
            </p>
            {ends ? (
              <div className="mt-0.5 md:hidden">
                <EndsInCell label={ends} />
              </div>
            ) : null}
          </div>
          <p className="hidden font-mono text-[11px] uppercase tracking-wide text-muted-foreground md:block">
            {categoryLabel(group.category)}
          </p>
          <div className="hidden md:block">
            <EndsInCell label={ends} />
          </div>
          <p className="font-mono text-sm tabular-nums text-up md:text-right">
            {cents(only.yes_price)}
          </p>
          <p className="font-mono text-sm tabular-nums text-down md:text-right">
            {cents(only.no_price)}
          </p>
          <p className="font-mono text-xs tabular-nums text-muted-foreground md:text-right">
            {formatVol(group.volume_24h)}
          </p>
          <div className="flex md:justify-end">
            <CreateButton live={Boolean(live)} onClick={() => onCreate(only)} />
          </div>
        </div>
      </li>
    );
  }

  const firstEnds = formatEndsIn(markets[0]!.end_at, Date.now(), {
    stillOpen: true,
  });
  const liveCount = markets.filter((m) => mirrors[m.id.toLowerCase()]).length;

  return (
    <li className="border-b border-border">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className={cn(
          "grid w-full grid-cols-1 gap-2 px-4 py-3.5 text-left transition-colors hover:bg-muted/40 md:items-center md:gap-3 md:px-6",
          COL
        )}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight">
            <span className="mr-2 font-mono text-[10px] text-muted-foreground">
              {expanded ? "▼" : "▶"}
            </span>
            {group.event_title}
          </p>
          <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
            {markets.length} outcomes
            {liveCount > 0 ? ` · ${liveCount} live` : ""}
            {firstEnds ? (
              <span className="normal-case tracking-normal"> · {firstEnds}</span>
            ) : null}
          </p>
        </div>
        <p className="hidden font-mono text-[11px] uppercase tracking-wide text-muted-foreground md:block">
          {categoryLabel(group.category)}
        </p>
        <div className="hidden md:block">
          <EndsInCell label={firstEnds} />
        </div>
        <p className="hidden md:block" />
        <p className="hidden md:block" />
        <p className="font-mono text-xs tabular-nums text-muted-foreground md:text-right">
          {formatVol(group.volume_24h)}
        </p>
        <p className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground md:text-right">
          {expanded ? "Hide" : "Expand"}
        </p>
      </button>
      {expanded ? (
        <ul className="divide-y divide-border/70 border-t border-border/70 bg-muted/20">
          {markets.map((m) => (
            <li key={m.id}>
              <SubMarketRow
                item={m}
                live={mirrors[m.id.toLowerCase()]}
                onCreate={onCreate}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function CreateMarketClient({
  initialGroups,
  mirroredPdas,
}: {
  initialGroups: MarketEventGroup[];
  mirroredPdas: Record<string, string>;
}) {
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState(() => filterGroups(initialGroups));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<CreateMarketCandidate | null>(null);
  const [open, setOpen] = useState(false);
  const [mirrors, setMirrors] = useState(mirroredPdas);

  const debouncedQ = useMemo(() => query.trim(), [query]);
  const marketCount = useMemo(
    () => groups.reduce((n, g) => n + openMarkets(g).length, 0),
    [groups]
  );

  const search = useCallback(
    async (q: string) => {
      if (!q) {
        setGroups(filterGroups(initialGroups));
        setError(null);
        return;
      }
      const qs = new URLSearchParams({ q, page: "1", limit: "20" });
      const res = await fetch(`/api/markets/search?${qs}`);
      const data = (await res.json()) as {
        ok?: boolean;
        groups?: MarketEventGroup[];
        error?: string;
      };
      if (!res.ok || !data.ok) throw new Error(data.error ?? "Search failed");
      setGroups(filterGroups(data.groups ?? []));
    },
    [initialGroups]
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      startTransition(async () => {
        try {
          await search(debouncedQ);
          setError(null);
        } catch {
          setError("Search failed");
        }
      });
    }, 400);
    return () => window.clearTimeout(t);
  }, [debouncedQ, search]);

  function openCreate(market: LiveMarketCase) {
    setSelected(toCandidate(market));
    setOpen(true);
  }

  return (
    <div className="flex flex-col">
      <div className="border-b border-border px-4 py-3 md:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Polymarket to launch…"
            aria-label="Search markets to create"
            className="h-9 max-w-md border-border bg-muted/40 text-sm"
            autoComplete="off"
          />
          <p className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            {pending
              ? "Searching…"
              : `${groups.length} events · ${marketCount} outcomes`}
          </p>
        </div>
      </div>

      <div
        className={cn(
          "sticky top-0 z-10 hidden border-b border-border bg-card/95 px-4 py-2 font-mono text-[10px] uppercase tracking-wide text-muted-foreground backdrop-blur-sm md:grid md:gap-3 md:px-6",
          COL
        )}
      >
        <span>Market</span>
        <span>Category</span>
        <span>Ends</span>
        <span className="text-right">Yes</span>
        <span className="text-right">No</span>
        <span className="text-right">Vol</span>
        <span className="text-right">Action</span>
      </div>

      {error ? (
        <p className="px-4 py-8 text-sm text-down md:px-6">{error}</p>
      ) : groups.length === 0 ? (
        <p className="px-4 py-10 text-sm text-muted-foreground md:px-6">
          {debouncedQ
            ? `No open markets for “${debouncedQ}”.`
            : "No open Polymarket markets to launch right now."}
        </p>
      ) : (
        <ul>
          {groups.map((g) => (
            <EventGroup
              key={g.event_id}
              group={g}
              mirrors={mirrors}
              onCreate={openCreate}
            />
          ))}
        </ul>
      )}

      <LaunchMarketModal
        open={open}
        onOpenChange={setOpen}
        market={selected}
        alreadyMirroredPda={
          selected ? mirrors[selected.conditionId.toLowerCase()] ?? null : null
        }
        onLaunched={(conditionId, marketPda) => {
          setMirrors((prev) => ({
            ...prev,
            [conditionId.toLowerCase()]: marketPda,
          }));
        }}
      />
    </div>
  );
}
