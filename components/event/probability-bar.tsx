"use client";

import { motion } from "motion/react";
import { formatPct } from "@/lib/data";

export function ProbabilityBar({ value }: { value: number }) {
  const pct = Math.round(value * 100);

  return (
    <div className="flex min-w-[140px] items-center gap-3">
      <div className="h-1.5 flex-1 overflow-hidden bg-muted">
        <motion.div
          className="h-full bg-signal"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      <span className="w-10 text-right font-mono text-sm tabular-nums">
        {formatPct(value)}
      </span>
    </div>
  );
}
