import { Suspense } from "react";
import { IntelFeed } from "@/components/intelligence/intel-feed";
import { IntelFilters } from "@/components/intelligence/intel-filters";
import { getIntelCases } from "@/lib/data";

export default async function IntelligencePage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const params = await searchParams;
  const viewParam = params.view ?? "all";
  const view =
    viewParam === "edges" ||
    viewParam === "traps" ||
    viewParam === "related"
      ? viewParam
      : "all";

  const cases = getIntelCases(view);
  const all = getIntelCases("all");
  const edgeCount = all.filter(
    (c) => c.intel.verdict === "research" || c.intel.verdict === "actionable"
  ).length;
  const trapCount = all.filter(
    (c) => c.intel.verdict === "false_signal"
  ).length;

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-3 border-b border-border px-4 py-5 md:flex-row md:items-end md:justify-between md:px-6">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">Intelligence</h1>
          <p className="mt-0.5 max-w-xl text-sm text-muted-foreground">
            Cross-venue moves, classified — what looks like an edge, what is a
            rule trap, and why.
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 md:items-end">
          <Suspense fallback={null}>
            <IntelFilters />
          </Suspense>
          <p className="font-mono text-xs text-muted-foreground">
            {cases.length} shown · {edgeCount} edges · {trapCount} traps
          </p>
        </div>
      </div>
      <IntelFeed cases={cases} />
    </div>
  );
}
