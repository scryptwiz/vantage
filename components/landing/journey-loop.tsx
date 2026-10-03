"use client";

import { motion, useInView } from "motion/react";
import { useRef } from "react";

export function JourneyLoop({ steps }: { steps: string[] }) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });

  return (
    <section
      ref={ref}
      className="border-t border-border bg-sidebar/50 px-5 py-16 md:px-10 md:py-20"
    >
      <div className="mx-auto max-w-4xl">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
          Daily loop
        </p>
        <h2 className="mt-3 max-w-lg text-2xl font-semibold tracking-tight">
          Markets change continuously. The product earns its keep when it finds
          a change you didn&apos;t notice.
        </h2>
        <ol className="mt-10 space-y-0">
          {steps.map((step, index) => (
            <motion.li
              key={step}
              initial={{ opacity: 0, x: -12 }}
              animate={inView ? { opacity: 1, x: 0 } : undefined}
              transition={{ delay: index * 0.08, duration: 0.4 }}
              className="flex items-baseline gap-4 border-t border-border py-4 last:border-b"
            >
              <span className="w-8 shrink-0 font-mono text-xs text-signal">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="text-base md:text-lg">{step}</span>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}
