import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CaseAnalyzeButton } from "@/components/intelligence/case-analyze-button";
import { CaseSkeleton } from "@/components/intelligence/case-skeleton";
import { EventSiblings } from "@/components/intelligence/event-siblings";
import { LiveTradesPanel } from "@/components/intelligence/live-trades-panel";
import { PriceCards } from "@/components/intelligence/price-cards";
import { ProbabilityChart } from "@/components/intelligence/probability-chart";
import { TradePreview } from "@/components/intelligence/trade-preview";
import { findJupiterByConditionId } from "@/lib/adapters/jupiter";
import { getPmAmmMarkets } from "@/lib/adapters/pm-amm";
import { fetchPriceHistory } from "@/lib/adapters/polymarket-clob";
import { getMirrorByConditionId } from "@/lib/venues";
import { categoryLabel } from "@/lib/classify-category";
import { formatMarketDateTime } from "@/lib/format-market-time";
import { getMarketCaseById } from "@/lib/intel-live";
import { resolveOutcomeLabels } from "@/lib/outcome-labels";

async function TradeCase({
  conditionId,
  eventSlug,
}: {
  conditionId: string;
  eventSlug: string | null;
}) {
  const item = await getMarketCaseById(conditionId, { eventSlug });
  if (!item) notFound();

  const outcomeLabels = resolveOutcomeLabels({
    headline: item.headline,
    eventTitle: item.event_title,
    groupItemTitle: item.group_item_title,
  });

  const started = formatMarketDateTime(item.start_at);
  const ends = formatMarketDateTime(item.end_at);

  const [history, jupiter, mirror] = await Promise.all([
    fetchPriceHistory(item.clob_token_ids[0] ?? ""),
    findJupiterByConditionId(
      item.id,
      item.event_title ?? item.headline
    ).catch(() => null),
    getMirrorByConditionId(item.id),
  ]);
  const mirrorMarket = mirror
    ? (await getPmAmmMarkets([mirror.market_pda])).get(mirror.market_pda) ?? null
    : null;

  return (
    <div className="flex flex-col lg:grid lg:min-h-[calc(100vh-3rem)] lg:grid-cols-[1.1fr_0.9fr]">
      <div className="flex min-w-0 flex-col border-border lg:border-r">
        <div className="border-b border-border px-4 py-4 md:px-5">
          <Link
            href="/intelligence"
            className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground transition-colors hover:text-signal"
          >
            ← Markets
          </Link>

          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <p className="font-mono text-[11px] uppercase tracking-wide text-signal">
              {item.venue ?? "polymarket"} · {categoryLabel(item.category)}
            </p>
            {item.closed ? (
              <span className="border border-border bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                Trade closed
              </span>
            ) : null}
          </div>

          {item.event_title && item.event_title !== item.headline ? (
            <p className="mt-2 text-sm font-medium text-muted-foreground">
              {item.event_title}
              {item.group_item_title ? (
                <span className="text-foreground">
                  {" "}
                  · {item.group_item_title}
                </span>
              ) : null}
            </p>
          ) : null}

          <h1 className="mt-1.5 text-xl font-semibold tracking-tight md:text-2xl">
            {item.group_item_title && item.event_title
              ? item.group_item_title
              : item.headline}
          </h1>

          {(started || ends) && (
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
              {started ? (
                <p>
                  <span className="text-signal">Started</span>{" "}
                  <span className="normal-case tracking-normal text-foreground">
                    {started}
                  </span>
                </p>
              ) : null}
              {ends ? (
                <p>
                  <span className="text-signal">Ends</span>{" "}
                  <span className="normal-case tracking-normal text-foreground">
                    {ends}
                  </span>
                </p>
              ) : (
                <p>
                  <span className="text-signal">Ends</span>{" "}
                  <span className="normal-case tracking-normal">TBD</span>
                </p>
              )}
            </div>
          )}

          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {item.summary}
          </p>

          <PriceCards
            yesPrice={item.yes_price}
            noPrice={item.no_price}
            tokenIds={item.clob_token_ids}
            href={item.polymarket_url}
            yesLabel={outcomeLabels.yesLabel}
            noLabel={outcomeLabels.noLabel}
          />

          <div className="mt-3 flex flex-wrap items-center gap-3">
            <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
              Listed on Polymarket
              {jupiter ? " · Jupiter" : ""}
              {mirror ? " · PREDICT devnet" : ""}
            </p>
            {item.volume_24h != null && item.volume_24h > 0 ? (
              <p className="font-mono text-xs text-muted-foreground">
                Vol 24h ·{" "}
                {item.volume_24h >= 1000
                  ? `${(item.volume_24h / 1000).toFixed(1)}K`
                  : item.volume_24h.toFixed(0)}
              </p>
            ) : null}
          </div>

          <Suspense fallback={null}>
            <EventSiblings
              eventSlug={item.event_slug}
              currentId={item.id}
              eventTitle={item.event_title}
            />
          </Suspense>

          <div className="mt-4 grid gap-3 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <ProbabilityChart points={history} />
            {!item.closed ? (
              <TradePreview
                yesLabel={outcomeLabels.yesLabel}
                noLabel={outcomeLabels.noLabel}
                polymarket={{
                  yesPrice: item.yes_price,
                  noPrice: item.no_price,
                  yesToken: item.clob_token_ids[0] ?? null,
                  noToken: item.clob_token_ids[1] ?? null,
                  url: item.polymarket_url,
                }}
                jupiter={
                  jupiter
                    ? {
                        marketId: jupiter.marketId,
                        url: jupiter.url,
                        buyYes: jupiter.buyYes,
                        buyNo: jupiter.buyNo,
                      }
                    : null
                }
                predict={
                  mirrorMarket && !mirrorMarket.resolved && mirrorMarket.secondsLeft > 0
                    ? {
                        pda: mirrorMarket.pda,
                        price: mirrorMarket.price,
                        url: mirrorMarket.url,
                      }
                    : null
                }
                launch={
                  mirror ? null : { conditionId: item.id, eventSlug: item.event_slug }
                }
              />
            ) : null}
          </div>
        </div>

        {!item.closed ? (
          <LiveTradesPanel
            key={item.clob_token_ids.join("|") || item.id}
            tokenIds={item.clob_token_ids}
          />
        ) : null}
      </div>

      {!item.closed ? (
        <aside className="border-t border-border px-4 py-4 md:px-5 lg:sticky lg:top-12 lg:h-[calc(100vh-3rem)] lg:overflow-y-auto lg:border-t-0">
          <h2 className="font-mono text-[11px] uppercase tracking-wide text-signal">
            Intelligence
          </h2>
          <div className="mt-4">
            <CaseAnalyzeButton
              marketId={item.id}
              eventSlug={item.event_slug}
              yesLabel={outcomeLabels.yesLabel}
              noLabel={outcomeLabels.noLabel}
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

export default async function TradeCasePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ event?: string }>;
}) {
  const { id: rawId } = await params;
  const { event: eventSlug } = await searchParams;
  const conditionId = decodeURIComponent(rawId);
  const slug = eventSlug ? decodeURIComponent(eventSlug) : null;

  return (
    <Suspense fallback={<CaseSkeleton />}>
      <TradeCase conditionId={conditionId} eventSlug={slug} />
    </Suspense>
  );
}
