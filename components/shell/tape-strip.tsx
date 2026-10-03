"use client";

import Link from "next/link";
import { motion } from "motion/react";
import type { TapeItem } from "@/types/market";

export function TapeStrip({ items }: { items: TapeItem[] }) {
  const loop = [...items, ...items];

  return (
    <div className="relative hidden min-w-0 flex-1 overflow-hidden border-x border-border md:block">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-background to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-background to-transparent" />
      <motion.div
        className="flex w-max gap-6 px-4 py-2"
        animate={{ x: ["0%", "-50%"] }}
        transition={{ duration: 40, ease: "linear", repeat: Infinity }}
      >
        {loop.map((item, index) => {
          const up = item.change >= 0;
          return (
            <Link
              key={`${item.id}-${index}`}
              href={`/events/${item.eventId}`}
              className="flex shrink-0 items-baseline gap-2 font-mono text-xs tracking-tight text-muted-foreground hover:text-foreground"
            >
              <span className="uppercase">{item.label}</span>
              <span className={up ? "text-up" : "text-down"}>
                {up ? "+" : ""}
                {item.change.toFixed(1)}
              </span>
              <span className="text-[10px] uppercase opacity-60">{item.venue}</span>
            </Link>
          );
        })}
      </motion.div>
    </div>
  );
}
