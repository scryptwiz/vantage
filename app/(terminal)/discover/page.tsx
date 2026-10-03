import { Suspense } from "react";
import { EventTable } from "@/components/discover/event-table";
import { RadarFilters } from "@/components/discover/radar-filters";
import { getEvents, getIntelligence } from "@/lib/data";
import type { SectorId } from "@/types/market";

export default async function DiscoveryPage({
  searchParams,
}: {
  searchParams: Promise<{ sector?: string; view?: string }>;
}) {
  const params = await searchParams;
  const sector = (params.sector as SectorId | undefined) ?? "all";
  const view = params.view ?? "all";
  let events = getEvents(sector);

  const intelligence = Object.fromEntries(
    events.map((event) => [event.id, getIntelligence(event.id)]).filter(([, v]) => v)
  ) as Record<string, NonNullable<ReturnType<typeof getIntelligence>>>;

  if (view === "edges") {
    events = events.filter((e) => {
      const v = intelligence[e.id]?.verdict;
      return v === "research" || v === "actionable";
    });
  }
  if (view === "traps") {
    events = events.filter((e) => intelligence[e.id]?.verdict === "false_signal");
  }

  const edgeCount = Object.values(intelligence).filter(
    (i) => i.verdict === "research" || i.verdict === "actionable"
  ).length;

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-3 border-b border-border px-4 py-4 md:flex-row md:items-end md:justify-between md:px-6">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Event radar</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Important moves, divergence, and rule risk — click a row to peek
            before you dive in.
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 md:items-end">
          <Suspense fallback={null}>
            <RadarFilters />
          </Suspense>
          <p className="font-mono text-xs text-muted-foreground">
            {events.length} shown · {edgeCount} research edges
          </p>
        </div>
      </div>
      <EventTable events={events} intelligence={intelligence} />
    </div>
  );
}
