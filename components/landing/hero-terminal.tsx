"use client";

import { motion } from "motion/react";

const rows = [
  { title: "UK snap election before Dec 2026", consensus: "22%", spread: "11", edge: true },
  { title: "Fed cut rates — June FOMC", consensus: "64%", spread: "9", edge: true },
  { title: "House majority — 2026 midterms", consensus: "53%", spread: "8", edge: true },
  { title: "BTC ≥ $100k on Jun 30", consensus: "47%", spread: "5", edge: false },
];

export function HeroTerminal() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.35, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="relative flex w-full max-w-xl flex-col overflow-hidden border border-border bg-background shadow-[0_24px_60px_-28px_oklch(0.18_0.02_250_/_0.35)] md:h-full md:min-h-0 md:max-w-none md:border-b-0 md:border-r-0"
      aria-hidden
    >
      <div className="flex h-10 shrink-0 items-center gap-3 border-b border-border px-4 md:h-11">
        <span className="text-sm font-semibold tracking-tight md:text-base">
          Vantage
        </span>
        <div className="flex flex-1 items-center gap-4 overflow-hidden font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
          <motion.span
            animate={{ x: [0, -80] }}
            transition={{ duration: 12, repeat: Infinity, ease: "linear" }}
            className="flex gap-5 whitespace-nowrap"
          >
            <span>
              Fed cut <span className="text-up">+3.2</span>
            </span>
            <span>
              Iran deal <span className="text-down">−1.8</span>
            </span>
            <span>
              UK snap <span className="text-up">+4.5</span>
            </span>
            <span>
              BTC 100k <span className="text-up">+2.1</span>
            </span>
            <span>
              Fed cut <span className="text-up">+3.2</span>
            </span>
            <span>
              Iran deal <span className="text-down">−1.8</span>
            </span>
          </motion.span>
        </div>
        <span className="hidden font-mono text-[10px] text-muted-foreground sm:inline">
          LIVE
        </span>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[5.5rem_1fr] sm:grid-cols-[7rem_1fr] lg:grid-cols-[8rem_1fr]">
        <div className="border-r border-border bg-sidebar py-2.5 text-xs text-muted-foreground md:text-sm">
          {["All", "Politics", "Macro", "Crypto"].map((label, i) => (
            <div
              key={label}
              className={
                i === 0
                  ? "border-l-2 border-signal bg-accent px-3 py-1.5 font-medium text-signal"
                  : "border-l-2 border-transparent px-3 py-1.5"
              }
            >
              {label}
            </div>
          ))}
        </div>

        <div className="flex min-h-0 flex-col overflow-hidden">
          <div className="shrink-0 border-b border-border px-4 py-2.5">
            <p className="text-sm font-semibold tracking-tight md:text-base">
              Event radar
            </p>
            <p className="text-[11px] text-muted-foreground md:text-xs">
              Divergence · rule risk · edges
            </p>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <table className="w-full text-left text-xs md:text-sm">
              <thead>
                <tr className="border-b border-border font-mono text-[10px] uppercase tracking-wide text-muted-foreground md:text-[11px]">
                  <th className="px-4 py-2 font-medium">Event</th>
                  <th className="px-2 py-2 font-medium">Yes</th>
                  <th className="px-4 py-2 font-medium">Spread</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <motion.tr
                    key={row.title}
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.55 + index * 0.07, duration: 0.35 }}
                    className="border-b border-border/70"
                  >
                    <td className="max-w-[12rem] truncate px-4 py-2.5 font-medium lg:max-w-[18rem]">
                      {row.title}
                    </td>
                    <td className="px-2 py-2.5 font-mono tabular-nums">
                      {row.consensus}
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-signal">
                      {row.spread} pts
                      {row.edge ? (
                        <span className="ml-1 text-[9px] font-sans font-semibold uppercase md:text-[10px]">
                          edge
                        </span>
                      ) : null}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-auto shrink-0 px-4 py-4">
            <div className="mb-1.5 flex justify-between font-mono text-[10px] text-muted-foreground md:text-[11px]">
              <span>Polymarket vs Kalshi</span>
              <span>9 pts</span>
            </div>
            <div className="h-1.5 overflow-hidden bg-muted md:h-2">
              <motion.div
                className="h-full bg-signal"
                initial={{ width: 0 }}
                animate={{ width: "71%" }}
                transition={{
                  delay: 0.9,
                  duration: 0.8,
                  ease: [0.22, 1, 0.36, 1],
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
