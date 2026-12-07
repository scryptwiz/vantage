import Link from "next/link";
import { Suspense } from "react";
import { formatRelativeTime } from "@/lib/data";
import {
  listProposedMarkets,
  TARGET_VENUE_LABELS,
  type ProposedMarket,
} from "@/lib/proposed-markets";
import { predictHref } from "@/lib/venues";
import { cn } from "@/lib/utils";

export const metadata = { title: "My markets · Vantage" };

async function MyMarketsList() {
  const rows = await listProposedMarkets();
  if (rows.length === 0) {
    return (
      <div className="px-4 py-12 text-center md:px-6">
        <p className="text-sm text-muted-foreground">
          No markets created yet. Open Create market and fill in the draft form.
        </p>
        <Link
          href="/create"
          className="mt-4 inline-block bg-signal px-4 py-2 font-mono text-[11px] uppercase tracking-wide text-signal-foreground hover:opacity-90"
        >
          Create market →
        </Link>
      </div>
    );
  }

  const drafts = rows.filter((r) => r.status === "draft" || r.status === "staged");
  const launched = rows.filter((r) => r.status === "launched");

  return (
    <div className="flex flex-col">
      <div className="border-b border-border px-4 py-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground md:px-6">
        {drafts.length} staged · {launched.length} launched · {rows.length} total
      </div>
      <ul>
        {rows.map((m) => (
          <ProposedRow key={m.id} market={m} />
        ))}
      </ul>
    </div>
  );
}

function ProposedRow({ market }: { market: ProposedMarket }) {
  return (
    <li className="border-b border-border">
      <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between md:px-6">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
            {TARGET_VENUE_LABELS[market.target_venue]} · {market.status}
            {" · "}
            {formatRelativeTime(market.created_at)} ago
          </p>
          <p className="mt-1 text-sm font-medium tracking-tight">{market.question}</p>
          {market.source_headline ? (
            market.source_url ? (
              <a
                href={market.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 block truncate text-xs text-muted-foreground hover:text-signal"
              >
                From · {market.source_headline}
              </a>
            ) : (
              <p className="mt-1 truncate text-xs text-muted-foreground">
                From · {market.source_headline}
              </p>
            )
          ) : null}
          {market.resolution_notes ? (
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {market.resolution_notes}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
          <span
            className={cn(
              "font-mono text-[10px] uppercase tracking-wide",
              market.status === "launched" ? "text-signal" : "text-muted-foreground"
            )}
          >
            {market.status}
          </span>
          {market.market_pda ? (
            <Link
              href={predictHref(market.market_pda)}
              className="font-mono text-[11px] uppercase tracking-wide text-signal hover:underline"
            >
              Open live →
            </Link>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export default function MyMarketsPage() {
  return (
    <div className="flex flex-col">
      <div className="border-b border-border px-4 py-4 md:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">My markets</h1>
            <p className="text-xs text-muted-foreground">
              Drafts wait here until a venue create API is ready. PREDICT
              publishes go live immediately and can be traded.
            </p>
          </div>
          <Link
            href="/create"
            className="bg-signal px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-signal-foreground hover:opacity-90"
          >
            Create market →
          </Link>
        </div>
      </div>
      <Suspense
        fallback={
          <p className="px-4 py-10 font-mono text-sm text-muted-foreground md:px-6">
            Loading your markets…
          </p>
        }
      >
        <MyMarketsList />
      </Suspense>
    </div>
  );
}
