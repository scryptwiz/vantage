import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CaseAnalyzeButton } from "@/components/intelligence/case-analyze-button";
import { CaseSkeleton } from "@/components/intelligence/case-skeleton";
import { LiveTradesPanel } from "@/components/intelligence/live-trades-panel";
import { PriceCards } from "@/components/intelligence/price-cards";
import { categoryLabel } from "@/lib/classify-category";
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

  return (
    <div className="flex flex-col">
      <div className="border-b border-border px-4 py-5 md:px-6">
        <Link
          href="/intelligence"
          className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground"
        >
          ← Markets
        </Link>

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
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
          <p className="mt-3 text-sm font-medium text-muted-foreground">
            {item.event_title}
            {item.group_item_title ? (
              <span className="text-foreground">
                {" "}
                · {item.group_item_title}
              </span>
            ) : null}
          </p>
        ) : null}

        <h1 className="mt-2 max-w-3xl text-xl font-semibold tracking-tight md:text-2xl">
          {item.group_item_title && item.event_title
            ? item.group_item_title
            : item.headline}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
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

        <div className="mt-4 flex flex-wrap items-center gap-3">
          {item.polymarket_url ? (
            <a
              href={item.polymarket_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center bg-ink px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-paper transition-opacity hover:opacity-90"
            >
              Open on Polymarket →
            </a>
          ) : null}
          {item.volume_24h != null && item.volume_24h > 0 ? (
            <p className="font-mono text-xs text-muted-foreground">
              Vol 24h ·{" "}
              {item.volume_24h >= 1000
                ? `${(item.volume_24h / 1000).toFixed(1)}K`
                : item.volume_24h.toFixed(0)}
            </p>
          ) : null}
        </div>
      </div>

      {!item.closed ? (
        <LiveTradesPanel
          key={item.clob_token_ids.join("|") || item.id}
          tokenIds={item.clob_token_ids}
        />
      ) : null}

      {!item.closed ? (
        <section className="px-4 py-6 md:px-6">
          <h2 className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            Intelligence
          </h2>
          <div className="mt-5">
            <CaseAnalyzeButton
              marketId={item.id}
              eventSlug={item.event_slug}
              yesLabel={outcomeLabels.yesLabel}
              noLabel={outcomeLabels.noLabel}
            />
          </div>
        </section>
      ) : null}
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
