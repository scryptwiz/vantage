import Link from "next/link";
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
  return (
    <div className="w-full">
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
        <span className="text-right">Open</span>
      </div>
      <ul>
        {markets.map((m) => {
          const internal = m.href.startsWith("/");
          const ends = formatEndsIn(m.endsAt, Date.now(), { stillOpen: true });
          const venues = [m.venue, ...m.alsoOn].map((v) => VENUE_NAMES[v]).join(" / ");
          const row = (
            <>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium tracking-tight">{m.title}</p>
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
            <li key={`${m.venue}:${m.id}`} className="border-b border-border">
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
        })}
      </ul>
    </div>
  );
}
