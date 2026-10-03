"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { HeroTerminal } from "@/components/landing/hero-terminal";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Cta = { label: string; href: string };

export function LandingHero({
  brand,
  headline,
  support,
  primaryCta,
  secondaryCta,
  promise,
}: {
  brand: string;
  headline: string;
  support: string;
  primaryCta: Cta;
  secondaryCta: Cta;
  promise: string;
}) {
  return (
    <section className="relative grid min-h-dvh grid-rows-[auto_minmax(0,1fr)] overflow-x-hidden md:h-dvh">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(90% 70% at 80% 20%, oklch(0.94 0.03 195 / 0.7), transparent 55%), radial-gradient(60% 50% at 10% 90%, oklch(0.96 0.015 240 / 0.9), transparent 50%), linear-gradient(180deg, oklch(0.99 0.006 240), oklch(0.975 0.01 220))",
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "linear-gradient(oklch(0.18 0.02 250 / 0.04) 1px, transparent 1px), linear-gradient(90deg, oklch(0.18 0.02 250 / 0.04) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage: "linear-gradient(to bottom, black 40%, transparent 95%)",
        }}
      />

      <header className="relative z-10 flex items-center justify-between px-5 py-4 md:px-10">
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5 }}
          className="text-xl font-semibold tracking-tight md:text-2xl"
        >
          {brand}
        </motion.p>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.15, duration: 0.45 }}
          className="flex items-center gap-2"
        >
          <Link
            href={primaryCta.href}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            {primaryCta.label}
          </Link>
        </motion.div>
      </header>

      <div className="relative z-10 grid min-h-0 grid-cols-1 grid-rows-[auto_auto] gap-8 px-5 pb-12 pt-4 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.15fr)] md:grid-rows-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-x-8 md:gap-y-0 md:px-0 md:pb-0 md:pt-0 md:pl-10 xl:pl-14 lg:gap-x-12">
        <div className="flex flex-col md:col-start-1 md:row-start-2">
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="text-[clamp(3.25rem,11vw,7rem)] font-semibold leading-[0.9] tracking-tight text-foreground"
          >
            {brand}
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="mt-5 max-w-md text-xl font-medium tracking-tight text-foreground md:text-2xl"
          >
            {headline}
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground md:text-base"
          >
            {support}
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.28, duration: 0.5 }}
            className="mt-7 flex flex-wrap items-center gap-3"
          >
            <Link
              href={primaryCta.href}
              className={cn(buttonVariants({ size: "lg" }))}
            >
              {primaryCta.label}
            </Link>
            <Link
              href={secondaryCta.href}
              className={cn(buttonVariants({ variant: "ghost", size: "lg" }))}
            >
              {secondaryCta.label}
            </Link>
          </motion.div>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.45, duration: 0.5 }}
            className="mt-8 max-w-sm border-l-2 border-signal pl-3 text-xs leading-relaxed text-muted-foreground"
          >
            {promise}
          </motion.p>
        </div>

        <div className="flex min-h-0 md:col-start-2 md:row-start-2 md:row-end-4">
          <HeroTerminal />
        </div>
      </div>
    </section>
  );
}
