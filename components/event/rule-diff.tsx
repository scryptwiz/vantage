"use client";

import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import type { VenueQuote } from "@/types/market";

function highlightTokens(text: string, other: string) {
  const otherWords = new Set(
    other
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 4)
  );
  return text.split(/(\s+)/).map((token, i) => {
    const clean = token.toLowerCase().replace(/[^a-z0-9]/g, "");
    const unique = clean.length > 4 && !otherWords.has(clean);
    return (
      <span
        key={`${token}-${i}`}
        className={unique ? "bg-accent text-signal underline decoration-signal/40" : undefined}
      >
        {token}
      </span>
    );
  });
}

export function RuleDiff({ venues }: { venues: VenueQuote[] }) {
  const pair = venues.slice(0, 2);
  const [focus, setFocus] = useState(0);
  const [showDiff, setShowDiff] = useState(true);

  const focused = pair[focus] ?? pair[0];
  const other = pair[focus === 0 ? 1 : 0] ?? pair[0];

  const rendered = useMemo(() => {
    if (!focused || !other) return null;
    return showDiff
      ? highlightTokens(focused.resolutionConditions, other.resolutionConditions)
      : focused.resolutionConditions;
  }, [focused, other, showDiff]);

  if (pair.length < 2) {
    return (
      <section className="px-4 py-5 md:px-6">
        <h2 className="text-sm font-semibold tracking-tight">Rule comparison</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Need two venues to compare resolution language.
        </p>
      </section>
    );
  }

  return (
    <section className="px-4 py-5 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">Rule check</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Highlighted words appear in one venue&apos;s rules but not the other —
            often where false signals hide.
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 font-mono text-[11px] text-muted-foreground">
          <input
            type="checkbox"
            checked={showDiff}
            onChange={(e) => setShowDiff(e.target.checked)}
            className="accent-[oklch(0.42_0.08_195)]"
          />
          Highlight differences
        </label>
      </div>

      <div className="mt-4 flex gap-2">
        {pair.map((venue, index) => (
          <button
            key={venue.contractId}
            type="button"
            onClick={() => setFocus(index)}
            className={cn(
              "px-3 py-1.5 font-mono text-xs uppercase tracking-wide transition-colors",
              focus === index
                ? "bg-signal text-signal-foreground"
                : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            {venue.label}
          </button>
        ))}
      </div>

      <motion.article
        key={focused.contractId}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="mt-4 border border-border p-4"
      >
        <h3 className="font-mono text-xs uppercase tracking-wide text-signal">
          {focused.label}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-foreground/90">{rendered}</p>
        <p className="mt-3 font-mono text-[11px] text-muted-foreground">
          {focused.contractId}
        </p>
      </motion.article>

      <div className="mt-3 grid gap-3 border border-border p-4 md:grid-cols-2">
        {pair.map((venue) => (
          <div key={`plain-${venue.contractId}`}>
            <p className="font-mono text-[10px] uppercase text-muted-foreground">
              {venue.label} — full text
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {venue.resolutionConditions}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
