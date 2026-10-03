"use client";

import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { DivergenceCell } from "@/components/discover/divergence-cell";
import {
  formatPct,
  formatRelativeTime,
  formatUsdCompact,
} from "@/lib/data";
import type { EventIntelligence, MarketEvent } from "@/types/market";

const verdictShort: Record<string, string> = {
  false_signal: "trap?",
  research: "research",
  related: "related",
  actionable: "edge",
  quiet: "quiet",
};

export function EventTable({
  events,
  intelligence,
}: {
  events: MarketEvent[];
  intelligence: Record<string, EventIntelligence>;
}) {
  const router = useRouter();
  const [expanded, setExpanded] = useState<string | null>(null);

  return (
    <div className="w-full overflow-x-auto scrollbar-none">
      <table className="w-full min-w-[880px] table-fixed border-collapse text-left text-sm">
        <colgroup>
          <col className="w-[34%]" />
          <col className="w-[10%]" />
          <col className="w-[12%]" />
          <col className="w-[10%]" />
          <col className="w-[12%]" />
          <col className="w-[11%]" />
          <col className="w-[11%]" />
        </colgroup>
        <thead>
          <tr className="border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground">
            <th className="px-4 py-2.5 font-medium">Event</th>
            <th className="px-3 py-2.5 font-medium">Consensus</th>
            <th className="px-3 py-2.5 font-medium">Spread</th>
            <th className="px-3 py-2.5 font-medium">Signal</th>
            <th className="px-3 py-2.5 font-medium">Venues</th>
            <th className="px-3 py-2.5 font-medium">24h vol</th>
            <th className="px-4 py-2.5 font-medium">Updated</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event, index) => {
            const intel = intelligence[event.id];
            const isOpen = expanded === event.id;

            return (
              <Fragment key={event.id}>
                <motion.tr
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: index * 0.03,
                    duration: 0.25,
                    ease: "easeOut",
                  }}
                  onClick={() => setExpanded(isOpen ? null : event.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setExpanded(isOpen ? null : event.id);
                    }
                  }}
                  tabIndex={0}
                  className="group cursor-pointer border-b border-border/80 hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                >
                  <td className="px-4 py-3 align-middle">
                    <span className="block font-medium text-foreground group-hover:text-signal">
                      {event.title}
                    </span>
                    <span className="mt-0.5 block text-xs capitalize text-muted-foreground">
                      {event.sector}
                      <span className="mx-1.5 text-border">·</span>
                      {event.entities.slice(0, 2).join(", ")}
                    </span>
                  </td>
                  <td className="px-3 py-3 align-middle font-mono text-sm tabular-nums">
                    {formatPct(event.consensus)}
                  </td>
                  <td className="px-3 py-3 align-middle">
                    <DivergenceCell value={event.divergence} />
                  </td>
                  <td className="px-3 py-3 align-middle font-mono text-[11px] uppercase tracking-wide text-signal">
                    {intel ? verdictShort[intel.verdict] : "—"}
                  </td>
                  <td className="px-3 py-3 align-middle font-mono text-xs uppercase text-muted-foreground">
                    {event.venues.map((v) => v.label.slice(0, 3)).join(" · ")}
                  </td>
                  <td className="px-3 py-3 align-middle font-mono text-sm tabular-nums text-muted-foreground">
                    {formatUsdCompact(event.volume24h)}
                  </td>
                  <td className="px-4 py-3 align-middle font-mono text-xs text-muted-foreground">
                    {formatRelativeTime(event.updatedAt)}
                  </td>
                </motion.tr>
                <AnimatePresence initial={false}>
                  {isOpen && intel ? (
                    <motion.tr
                      key={`${event.id}-detail`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="border-b border-border/80 bg-accent/30"
                    >
                      <td colSpan={7} className="px-4 py-3">
                        <div className="flex flex-wrap items-end justify-between gap-4">
                          <div className="max-w-xl">
                            <p className="font-mono text-[10px] uppercase tracking-wide text-signal">
                              {intel.match} · {intel.verdict.replace("_", " ")}
                            </p>
                            <p className="mt-1 text-sm text-foreground">
                              {intel.hook}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {intel.afterCosts}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              router.push(`/events/${event.id}`);
                            }}
                            className="shrink-0 bg-ink px-3 py-1.5 text-xs font-medium text-paper transition-opacity hover:opacity-90"
                          >
                            Open event →
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  ) : null}
                </AnimatePresence>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
