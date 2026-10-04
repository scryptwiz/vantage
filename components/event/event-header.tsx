import Link from "next/link";
import type { MarketEvent } from "@/types/market";
import { formatPct, formatPoints, formatUsdCompact } from "@/lib/data";

export function EventHeader({ event }: { event: MarketEvent }) {
  return (
    <header className="border-b border-border px-4 py-5 md:px-6">
      <Link
        href="/intelligence"
        className="text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        ← Intelligence
      </Link>
      <h1 className="mt-3 max-w-3xl text-2xl font-semibold tracking-tight text-foreground md:text-[1.75rem] md:leading-snug">
        {event.title}
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{event.summary}</p>
      <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs text-muted-foreground">
        <div>
          <dt className="inline text-[10px] uppercase tracking-wide">Sector </dt>
          <dd className="inline capitalize text-foreground">{event.sector}</dd>
        </div>
        <div>
          <dt className="inline text-[10px] uppercase tracking-wide">Consensus </dt>
          <dd className="inline text-foreground">{formatPct(event.consensus)}</dd>
        </div>
        <div>
          <dt className="inline text-[10px] uppercase tracking-wide">Spread </dt>
          <dd className="inline text-signal">{formatPoints(event.divergence)}</dd>
        </div>
        <div>
          <dt className="inline text-[10px] uppercase tracking-wide">24h vol </dt>
          <dd className="inline text-foreground">
            {formatUsdCompact(event.volume24h)}
          </dd>
        </div>
        <div className="basis-full sm:basis-auto">
          <dt className="inline text-[10px] uppercase tracking-wide">Entities </dt>
          <dd className="inline text-foreground">{event.entities.join(" · ")}</dd>
        </div>
      </dl>
    </header>
  );
}
