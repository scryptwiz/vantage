"use client";

import { motion } from "motion/react";
import { ProbabilityBar } from "@/components/event/probability-bar";
import { formatUsdCompact } from "@/lib/data";
import type { VenueQuote } from "@/types/market";

export function VenueCompare({ venues }: { venues: VenueQuote[] }) {
  return (
    <section className="border-b border-border">
      <div className="flex items-baseline justify-between px-4 py-3 md:px-6">
        <h2 className="text-sm font-semibold tracking-tight">Venue compare</h2>
        <p className="font-mono text-[11px] text-muted-foreground">
          Yes probability · fees net of display
        </p>
      </div>
      <div className="overflow-x-auto scrollbar-none">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead>
            <tr className="border-y border-border bg-muted/40 text-[11px] uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-2 text-left font-medium md:px-6">Venue</th>
              <th className="px-3 py-2 text-left font-medium">Yes</th>
              <th className="px-3 py-2 text-left font-medium">Liquidity</th>
              <th className="px-3 py-2 text-left font-medium">24h vol</th>
              <th className="px-3 py-2 text-left font-medium">Spread</th>
              <th className="px-4 py-2 text-left font-medium md:px-6">Taker fee</th>
            </tr>
          </thead>
          <tbody>
            {venues.map((venue, index) => (
              <motion.tr
                key={venue.contractId}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 + index * 0.06, duration: 0.3 }}
                className="border-b border-border/80"
              >
                <td className="px-4 py-3.5 font-medium md:px-6">{venue.label}</td>
                <td className="px-3 py-3.5">
                  <ProbabilityBar value={venue.yesPrice} />
                </td>
                <td className="px-3 py-3.5 font-mono text-muted-foreground tabular-nums">
                  {formatUsdCompact(venue.liquidity)}
                </td>
                <td className="px-3 py-3.5 font-mono text-muted-foreground tabular-nums">
                  {formatUsdCompact(venue.volume24h)}
                </td>
                <td className="px-3 py-3.5 font-mono tabular-nums">
                  {(venue.spread * 100).toFixed(0)}¢
                </td>
                <td className="px-4 py-3.5 font-mono tabular-nums md:px-6">
                  {(venue.takerFee * 100).toFixed(0)}%
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
