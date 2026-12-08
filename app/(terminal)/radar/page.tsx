import Link from "next/link";
import { cache, Suspense } from "react";
import { formatRelativeTime } from "@/lib/data";
import {
  catalystAlerts,
  executionComparison,
  loadRadarUniverse,
  priceAnomalies,
  unmatchedNewsGaps,
  volumeSpikes,
  type RadarMarket,
} from "@/lib/radar";
import { cn } from "@/lib/utils";

export const metadata = { title: "Radar · Vantage" };

const universe = cache(() => loadRadarUniverse());

function cents(p: number | null) {
  if (p == null || !Number.isFinite(p)) return "—";
  return `${(p * 100).toFixed(1)}¢`;
}

function pts(delta: number | null) {
  if (delta == null || !Number.isFinite(delta) || delta === 0) return "—";
  return `${delta > 0 ? "+" : ""}${(delta * 100).toFixed(1)} pts`;
}

function usd(v: number | null) {
  if (v == null || !Number.isFinite(v)) return "—";
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${v.toFixed(0)}`;
}

function Panel({
  title,
  hint,
  children,
  className,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border border-border bg-card/40", className)}>
      <header className="border-b border-border px-3 py-2">
        <h2 className="font-mono text-[11px] uppercase tracking-wide text-signal">{title}</h2>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>
      </header>
      {children}
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="px-3 py-6 text-xs text-muted-foreground">{text}</p>;
}

function Loading() {
  return (
    <div className="space-y-2 px-3 py-3" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-8 animate-pulse bg-muted/50" />
      ))}
    </div>
  );
}

function MarketRow({ m, right }: { m: RadarMarket; right: React.ReactNode }) {
  return (
    <li className="border-b border-border last:border-b-0">
      <Link
        href={m.href}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 hover:bg-muted/50"
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-medium tracking-tight">{m.title}</p>
          <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
            YES {cents(m.yesPrice)} · Investigate →
          </p>
        </div>
        <div className="text-right font-mono text-xs tabular-nums">{right}</div>
      </Link>
    </li>
  );
}

async function PriceAnomalies() {
  const rows = priceAnomalies(await universe());
  if (rows.length === 0) return <Empty text="No outsized moves on the board right now." />;
  return (
    <ul>
      {rows.map((m) => {
        const lead = Math.abs(m.change1h ?? 0) >= 0.03 ? m.change1h : m.change24h;
        return (
          <MarketRow
            key={m.id}
            m={m}
            right={
              <>
                <p className={cn((lead ?? 0) >= 0 ? "text-up" : "text-down")}>{pts(lead)}</p>
                <p className="text-[10px] text-muted-foreground">
                  1h {pts(m.change1h)} · 24h {pts(m.change24h)}
                </p>
              </>
            }
          />
        );
      })}
    </ul>
  );
}

async function VolumeSpikes() {
  const rows = volumeSpikes(await universe());
  if (rows.length === 0) return <Empty text="No volume more than 2× its weekly average." />;
  return (
    <ul>
      {rows.map((m) => (
        <MarketRow
          key={m.id}
          m={m}
          right={
            <>
              <p className="text-signal">{(m.volume24h! / m.avgDailyVolume!).toFixed(1)}×</p>
              <p className="text-[10px] text-muted-foreground">
                {usd(m.volume24h)} vs {usd(m.avgDailyVolume)}/day
              </p>
            </>
          }
        />
      ))}
    </ul>
  );
}

async function Catalysts() {
  const alerts = await catalystAlerts(await universe());
  if (alerts.length === 0) return <Empty text="No fresh news matched to open markets in the last day." />;
  return (
    <ul>
      {alerts.map((a) => (
        <li key={a.newsId} className="border-b border-border px-3 py-2.5 last:border-b-0">
          <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
            {a.source} · {formatRelativeTime(a.publishedAt)} ago · matched {a.matched.join(", ")}
          </p>
          {a.newsUrl ? (
            <a
              href={a.newsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-0.5 block text-sm font-medium tracking-tight hover:text-signal"
            >
              {a.newsHeadline}
            </a>
          ) : (
            <p className="mt-0.5 text-sm font-medium tracking-tight">{a.newsHeadline}</p>
          )}
          <Link
            href={a.market.href}
            className="mt-1 flex items-center justify-between gap-3 text-xs text-muted-foreground hover:text-signal"
          >
            <span className="truncate">↳ {a.market.title}</span>
            <span className="shrink-0 font-mono text-[11px] uppercase tracking-wide text-signal">
              Investigate →
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function NoMarketYet() {
  const gaps = await unmatchedNewsGaps(await universe(), 12);
  if (gaps.length === 0) {
    return <Empty text="Every recent headline maps to an open market right now." />;
  }
  return (
    <ul>
      {gaps.map((g) => (
        <li key={g.newsId} className="border-b border-border px-3 py-2.5 last:border-b-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="border border-down/50 bg-down/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-down">
              No market yet
            </span>
            <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
              {g.source} · {formatRelativeTime(g.publishedAt)} ago
            </span>
          </div>
          {g.url ? (
            <a
              href={g.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 block text-sm font-medium tracking-tight hover:text-signal"
            >
              {g.headline}
            </a>
          ) : (
            <p className="mt-1 text-sm font-medium tracking-tight">{g.headline}</p>
          )}
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 truncate text-xs text-muted-foreground">
              Suggested · {g.suggestedQuestion}
            </p>
            <Link
              href={`/create?q=${encodeURIComponent(g.suggestedQuestion)}`}
              className="shrink-0 font-mono text-[11px] uppercase tracking-wide text-signal hover:underline"
            >
              Create market →
            </Link>
          </div>
        </li>
      ))}
    </ul>
  );
}

async function Execution() {
  const rows = await executionComparison(100);
  if (rows.length === 0) {
    return <Empty text="No contracts listed on more than one venue right now." />;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[40rem] font-mono text-xs">
        <thead>
          <tr className="border-b border-border text-[10px] uppercase tracking-wide text-muted-foreground">
            <th className="px-3 py-2 text-left font-normal">Market · $100 of YES</th>
            <th className="px-3 py-2 text-right font-normal">Polymarket</th>
            <th className="px-3 py-2 text-right font-normal">Jupiter</th>
            <th className="px-3 py-2 text-right font-normal">PREDICT devnet</th>
            <th className="px-3 py-2 text-right font-normal">Spread</th>
            <th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const prices = [r.polymarket, r.jupiter, r.predict].filter(
              (p): p is number => p != null
            );
            const best = prices.length ? Math.min(...prices) : null;
            const spread = prices.length > 1 ? Math.max(...prices) - Math.min(...prices) : null;
            const cell = (p: number | null, href: string | null) => (
              <td
                className={cn(
                  "px-3 py-2 text-right tabular-nums",
                  p != null && p === best && prices.length > 1 ? "text-up" : ""
                )}
              >
                {href && p != null ? (
                  <a
                    href={href}
                    target={href.startsWith("/") ? undefined : "_blank"}
                    rel="noopener noreferrer"
                    className="hover:underline"
                  >
                    {cents(p)}
                  </a>
                ) : (
                  cents(p)
                )}
              </td>
            );
            return (
              <tr key={r.conditionId} className="border-b border-border last:border-b-0">
                <td className="max-w-0 truncate px-3 py-2 font-sans text-sm">{r.title}</td>
                {cell(r.polymarket, null)}
                {cell(r.jupiter, r.jupiterUrl)}
                {cell(r.predict, r.predictUrl)}
                <td className="px-3 py-2 text-right tabular-nums text-signal">
                  {spread != null ? `${(spread * 100).toFixed(1)}¢` : "—"}
                </td>
                <td className="px-3 py-2 text-right">
                  <Link href={r.href} className="uppercase tracking-wide text-signal hover:underline">
                    Investigate →
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function RadarPage() {
  return (
    <div className="flex flex-col">
      <div className="border-b border-border px-4 py-4 md:px-6">
        <h1 className="text-lg font-semibold tracking-tight">Radar</h1>
        <p className="text-xs text-muted-foreground">
          What moved, what is trading hot, what news just landed, and where the same
          contract is cheaper to buy.
        </p>
      </div>
      <div className="grid gap-4 px-4 py-4 md:px-6 lg:grid-cols-2">
        <Panel title="Price anomalies" hint="Moves of 3+ pts in an hour or 8+ pts in a day">
          <Suspense fallback={<Loading />}>
            <PriceAnomalies />
          </Suspense>
        </Panel>
        <Panel title="Volume spikes" hint="24h volume above 2× the 7-day daily average">
          <Suspense fallback={<Loading />}>
            <VolumeSpikes />
          </Suspense>
        </Panel>
        <Panel
          title="Catalyst alerts"
          hint="Fresh headlines from the news feed matched to open markets"
          className="lg:col-span-2"
        >
          <Suspense fallback={<Loading />}>
            <Catalysts />
          </Suspense>
        </Panel>
        <Panel
          title="No market yet"
          hint="Recent news that does not clearly match any open market — create one if it matters"
          className="lg:col-span-2"
        >
          <Suspense fallback={<Loading />}>
            <NoMarketYet />
          </Suspense>
        </Panel>
        <Panel
          title="Cross-venue execution"
          hint="Average fill price for $100 of YES on each venue that lists the same contract"
          className="lg:col-span-2"
        >
          <Suspense fallback={<Loading />}>
            <Execution />
          </Suspense>
          <p className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
            Price differences are not guaranteed arbitrage. Fees, settlement rules, network
            (PREDICT is devnet), and fill timing differ between venues.
          </p>
        </Panel>
      </div>
    </div>
  );
}
