import { notFound } from "next/navigation";
import { EventHeader } from "@/components/event/event-header";
import { IntelligenceCase } from "@/components/event/intelligence-case";
import { RuleDiff } from "@/components/event/rule-diff";
import { VenueCompare } from "@/components/event/venue-compare";
import { getBriefing, getEvent, getIntelligence } from "@/lib/data";

export default async function EventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const event = getEvent(id);
  if (!event) notFound();

  const briefing = getBriefing(event.id);
  const intel = getIntelligence(event.id);

  return (
    <article>
      <EventHeader event={event} />
      {intel ? (
        <IntelligenceCase intel={intel} briefing={briefing} />
      ) : briefing ? (
        <IntelligenceCase
          intel={{
            match: "uncertain",
            matchNote: event.summary,
            verdict: "research",
            hook: briefing.headline,
            afterCosts: "See venue evidence below.",
            leadingVenue: event.venues[0]?.venue ?? "polymarket",
            actionLabel: "Review venues",
            actionHref: `#evidence`,
          }}
          briefing={briefing}
        />
      ) : null}
      <div id="evidence">
        <div className="border-b border-border px-4 py-3 md:px-6">
          <h2 className="text-sm font-semibold tracking-tight">
            Evidence across venues
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Prices, liquidity, and resolution rules that support the case above.
          </p>
        </div>
        <VenueCompare venues={event.venues} />
        <RuleDiff venues={event.venues} />
      </div>
    </article>
  );
}
