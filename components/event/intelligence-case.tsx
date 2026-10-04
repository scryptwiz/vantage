"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { Badge } from "@/components/ui/badge";
import type { EventBriefing, EventIntelligence } from "@/types/market";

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

export function IntelligenceCase({
  intel,
  briefing,
}: {
  intel: EventIntelligence;
  briefing?: EventBriefing;
}) {
  const [watching, setWatching] = useState(false);
  const up = briefing?.direction === "up";

  return (
    <section className="border-b border-border px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] uppercase tracking-wide text-signal">
            Intelligence case
          </p>
          <p className="mt-1 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            {labels[intel.verdict]} · match:{" "}
            {labels[intel.match] ?? intel.match}
          </p>
          <h2 className="mt-3 text-xl font-semibold tracking-tight text-foreground">
            {intel.hook}
          </h2>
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

      {briefing ? (
        <div className="mt-6 max-w-2xl border-t border-border pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight">
              Why it moved
            </h3>
            <Badge
              variant="secondary"
              className={
                up
                  ? "font-mono text-[11px] text-up"
                  : "font-mono text-[11px] text-down"
              }
            >
              {up ? "+" : "−"}
              {Math.abs(briefing.movedPoints).toFixed(1)} pts
            </Badge>
          </div>
          <p className="mt-2 text-base font-medium tracking-tight">
            {briefing.headline}
          </p>
          <div className="mt-3 space-y-3 text-sm leading-relaxed text-muted-foreground">
            {briefing.paragraphs.map((paragraph) => (
              <p key={paragraph.slice(0, 24)}>{paragraph}</p>
            ))}
          </div>
          <ul className="mt-4 space-y-1.5 border-t border-border pt-3">
            {briefing.citations.map((citation) => (
              <li key={citation.url} className="text-xs">
                <a
                  href={citation.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-signal underline-offset-2 hover:underline"
                >
                  {citation.source}
                </a>
                <span className="ml-2 font-mono text-muted-foreground">
                  {new Date(citation.publishedAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
