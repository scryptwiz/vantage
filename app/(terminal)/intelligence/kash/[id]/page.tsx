import Link from "next/link";
import { notFound } from "next/navigation";
import { CaseAnalyzeButton } from "@/components/intelligence/case-analyze-button";
import { PriceCards } from "@/components/intelligence/price-cards";
import { VenueLogo } from "@/components/venues/venue-logo";
import { getKashMarket } from "@/lib/adapters/kash";
import { categoryLabel } from "@/lib/classify-category";
import { formatMarketDateTime } from "@/lib/format-market-time";

function cents(p: number | null) {
  if (p == null || !Number.isFinite(p)) return "—";
  return `${(p * 100).toFixed(p < 0.1 || p > 0.9 ? 1 : 0)}¢`;
}

export default async function KashMarketPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: rawId } = await params;
  const id = decodeURIComponent(rawId);
  const market = await getKashMarket(id);
  if (!market) notFound();

  const outcomes = [...market.outcomes].sort((a, b) => a.index - b.index);
  const yesLabel = outcomes[0]?.label || "Yes";
  const noLabel = outcomes[1]?.label || "No";
  const ends = formatMarketDateTime(market.endsAt);
  const open = market.tradeable;
  const rules =
    market.resolutionCriteria?.trim() ||
    market.description?.trim() ||
    null;

  return (
    <div className="flex flex-col lg:grid lg:min-h-[calc(100vh-3rem)] lg:grid-cols-[1.1fr_0.9fr]">
      <div className="flex min-w-0 flex-col border-border lg:border-r">
        <div className="border-b border-border px-4 py-4 md:px-5">
          <Link
            href="/intelligence?venue=kash"
            className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground transition-colors hover:text-signal"
          >
            ← Kash markets
          </Link>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <div className="flex items-center gap-2">
              <VenueLogo venue="kash" />
              <p className="font-mono text-[11px] uppercase tracking-wide text-signal">
                Kash · {market.chain === "solana" ? "Solana" : market.chain} ·{" "}
                {categoryLabel(market.category)}
              </p>
            </div>
            {!open ? (
              <span className="border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                Trade closed
              </span>
            ) : null}
          </div>

          <h1 className="mt-2 text-xl font-semibold tracking-tight md:text-2xl">
            {market.title}
          </h1>

          {ends ? (
            <p className="mt-3 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
              <span className="text-signal">Ends</span>{" "}
              <span className="normal-case tracking-normal text-foreground">
                {ends}
              </span>
            </p>
          ) : null}

          {market.description ? (
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {market.description}
            </p>
          ) : null}

          {rules && rules !== market.description ? (
            <p className="mt-2 border border-border bg-card/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              <span className="font-mono text-[10px] uppercase tracking-wide text-signal">
                Resolution
              </span>
              <span className="mt-1 block">{rules}</span>
            </p>
          ) : null}

          {outcomes.length <= 2 ? (
            <PriceCards
              yesPrice={market.yesPrice}
              noPrice={market.noPrice}
              tokenIds={[]}
              href={market.url}
              yesLabel={yesLabel}
              noLabel={noLabel}
            />
          ) : (
            <div className="mt-4 border border-border bg-card/40">
              <h2 className="border-b border-border px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
                Outcomes
              </h2>
              <ul className="divide-y divide-border">
                {outcomes.map((o) => (
                  <li
                    key={o.index}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                  >
                    <span className="truncate">{o.label}</span>
                    <span className="shrink-0 font-mono tabular-nums text-signal">
                      {cents(o.probability)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
              Listed on Kash
            </p>
            {market.volumeUsd > 0 ? (
              <p className="font-mono text-xs text-muted-foreground">
                Vol ·{" "}
                {market.volumeUsd >= 1000
                  ? `${(market.volumeUsd / 1000).toFixed(1)}K`
                  : market.volumeUsd.toFixed(0)}
              </p>
            ) : null}
          </div>

          <div className="mt-4 border border-border bg-card/40 px-3 py-3">
            <h2 className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
              Execution
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Review the evidence here first. When you are ready to trade, open
              the live book on Kash.
            </p>
            <a
              href={market.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex border border-signal/50 bg-signal/10 px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-signal transition-colors hover:bg-signal/20"
            >
              Trade on Kash ↗
            </a>
          </div>
        </div>
      </div>

      {open ? (
        <aside className="border-t border-border px-4 py-4 md:px-5 lg:sticky lg:top-12 lg:h-[calc(100vh-3rem)] lg:overflow-y-auto lg:border-t-0">
          <h2 className="font-mono text-[11px] uppercase tracking-wide text-signal">
            Intelligence
          </h2>
          <div className="mt-4">
            <CaseAnalyzeButton
              marketId={market.id}
              yesLabel={yesLabel}
              noLabel={noLabel}
            />
          </div>
        </aside>
      ) : (
        <aside className="border-t border-border px-4 py-6 md:px-5 lg:border-t-0">
          <p className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            Closed · intelligence unavailable
          </p>
        </aside>
      )}
    </div>
  );
}
