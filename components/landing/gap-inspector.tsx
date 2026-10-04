"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import type { LandingGap, OpportunityVerdict } from "@/types/market";

const verdictLabel: Record<OpportunityVerdict, string> = {
  false_signal: "False signal",
  research: "Worth research",
  related: "Related — not equivalent",
  actionable: "Actionable edge",
  quiet: "Inside noise",
};

export function GapInspector({ gaps }: { gaps: LandingGap[] }) {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <section className="border-t border-border px-5 py-16 md:px-10 md:py-24">
      <div className="mx-auto max-w-3xl">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-signal">
          Try this
        </p>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight md:text-3xl">
          Spot the trap before you size it.
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
          Tap a gap. See whether the disagreement survives rules, fees, and
          match class — or collapses into a false signal.
        </p>

        <ul className="mt-10 divide-y divide-border border-y border-border">
          {gaps.map((gap, index) => {
            const open = openId === gap.id;
            return (
              <li key={gap.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : gap.id)}
                  className="flex w-full items-start justify-between gap-4 py-5 pl-2 pr-6 text-left transition-colors hover:bg-muted/40 md:pr-8"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] text-muted-foreground">
                      0{index + 1} · {gap.spread}
                    </p>
                    <p className="mt-1 text-base font-medium tracking-tight md:text-lg">
                      {gap.teaser}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {gap.question}
                    </p>
                  </div>
                  <motion.span
                    animate={{ rotate: open ? 45 : 0 }}
                    className="mt-1 shrink-0 font-mono text-xl text-signal"
                    aria-hidden
                  >
                    +
                  </motion.span>
                </button>
                <AnimatePresence initial={false}>
                  {open ? (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-border/70 bg-accent/40 pb-5 pl-2 pr-6 pt-4 md:pr-8">
                        <p className="font-mono text-[11px] uppercase tracking-wide text-signal">
                          {verdictLabel[gap.verdict]}
                        </p>
                        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-foreground">
                          {gap.reveal}
                        </p>
                        <Link
                          href={gap.href}
                          className="mt-4 inline-flex text-sm font-medium text-signal underline-offset-4 hover:underline"
                        >
                          Open the event page →
                        </Link>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
