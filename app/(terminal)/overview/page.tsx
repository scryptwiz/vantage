import Link from "next/link";
import { Suspense } from "react";
import { VenueStrip } from "@/components/venues/venue-strip";

export const metadata = { title: "Overview · Vantage" };

const ACTIONS = [
  {
    title: "Markets",
    body: "Browse live venues in one board — add more rails as you scale.",
    href: "/intelligence",
    cta: "Open markets →",
  },
  {
    title: "Radar",
    body: "Price anomalies, volume spikes, catalysts, and cross-venue fills.",
    href: "/radar",
    cta: "Explore radar →",
  },
  {
    title: "Create market",
    body: "Write a binary market draft and choose which venue to list it on.",
    href: "/create",
    cta: "Create market →",
  },
  {
    title: "Verdict ledger",
    body: "Every Analyze call committed onchain — audit the track record.",
    href: "/ledger",
    cta: "Open ledger →",
  },
] as const;

export default function OverviewPage() {
  return (
    <div className="flex flex-col">
      <div className="border-b border-border px-4 py-4 md:px-6">
        <h1 className="text-lg font-semibold tracking-tight">Overview</h1>
        <p className="text-xs text-muted-foreground">
          Multi-venue intelligence with commitments and trades on Solana
        </p>
        <div className="mt-3">
          <Suspense fallback={null}>
            <VenueStrip active="polymarket" />
          </Suspense>
        </div>
      </div>
      <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 md:px-6">
        {ACTIONS.map((a) => (
          <Link
            key={a.href + a.title}
            href={a.href}
            className="border border-border bg-card/40 px-4 py-4 transition-colors hover:border-signal/40 hover:bg-card"
          >
            <h2 className="font-mono text-[11px] uppercase tracking-wide text-signal">
              {a.title}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">{a.body}</p>
            <p className="mt-3 font-mono text-[11px] uppercase tracking-wide text-foreground">
              {a.cta}
            </p>
          </Link>
        ))}
      </div>
      <p className="border-t border-border px-4 py-3 font-mono text-[10px] uppercase tracking-wide text-muted-foreground md:px-6">
        Discover / Research / Create / Trade / Verify
      </p>
    </div>
  );
}
