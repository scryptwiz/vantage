import { notFound } from "next/navigation";
import { EventHeader } from "@/components/event/event-header";
import { MoveBriefing } from "@/components/event/move-briefing";
import { OpportunityPanel } from "@/components/event/opportunity-panel";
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
      {intel ? <OpportunityPanel intel={intel} /> : null}
      <VenueCompare venues={event.venues} />
      {briefing ? <MoveBriefing briefing={briefing} /> : null}
      <RuleDiff venues={event.venues} />
    </article>
  );
}
