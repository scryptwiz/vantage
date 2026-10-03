"use client";

import { useState } from "react";
import { motion } from "motion/react";
import type { EventIntelligence } from "@/types/market";

const labels: Record<string, string> = {
  false_signal: "False signal risk",
  research: "Research opportunity",
  related: "Related contracts",
  actionable: "Actionable after costs",
  quiet: "Inside noise",
  equivalent: "Equivalent",
  uncertain: "Uncertain match",
  different: "Not comparable",
};

export function OpportunityPanel({ intel }: { intel: EventIntelligence }) {
  const [watching, setWatching] = useState(false);

  return (
    <section className="border-b border-border px-4 py-5 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="text-sm font-semibold tracking-tight">Opportunity</h2>
          <p className="mt-1 font-mono text-[11px] uppercase tracking-wide text-signal">
            {labels[intel.verdict]} · match: {labels[intel.match] ?? intel.match}
          </p>
          <p className="mt-3 text-base font-medium tracking-tight">{intel.hook}</p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {intel.matchNote}
          </p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">After costs · </span>
            {intel.afterCosts}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <motion.a
            href={intel.actionHref}
            target={intel.actionHref.startsWith("http") ? "_blank" : undefined}
            rel="noopener noreferrer"
            whileHover={{ y: -1 }}
            className="inline-flex items-center justify-center bg-ink px-3 py-2 text-xs font-medium text-paper"
          >
            {intel.actionLabel}
          </motion.a>
          <button
            type="button"
            onClick={() => setWatching((w) => !w)}
            className="border border-border px-3 py-2 text-xs font-medium transition-colors hover:bg-muted"
          >
            {watching ? "Watching ✓" : "Add to watchlist"}
          </button>
        </div>
      </div>
    </section>
  );
}
