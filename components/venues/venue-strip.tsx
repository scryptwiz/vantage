"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { VENUE_NAMES, VenueLogo } from "@/components/venues/venue-logo";
import { cn } from "@/lib/utils";
import type { TerminalVenue } from "@/types/market";

const CARDS: Array<{
  venue: TerminalVenue;
  note: string;
  planned?: boolean;
  proposed?: boolean;
}> = [
  { venue: "polymarket", note: "Market venue · Polygon" },
  { venue: "jupiter", note: "Market venue · Solana" },
  { venue: "predict", note: "pm-AMM · Solana devnet" },
  { venue: "kash", note: "Proposed", proposed: true },
  { venue: "world", note: "Planned", planned: true },
];

function venueHref(venue: TerminalVenue, q: string) {
  const params = new URLSearchParams();
  if (venue !== "polymarket") params.set("venue", venue);
  if (q) params.set("q", q);
  const qs = params.toString();
  return qs ? `/intelligence?${qs}` : "/intelligence";
}

export function VenueStrip({ active }: { active: TerminalVenue }) {
  const searchParams = useSearchParams();
  const q = (searchParams.get("q") ?? "").trim();

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {CARDS.map((card) => {
        const selected = card.venue === active;
        const disabled = card.planned || card.proposed;
        const body = (
          <>
            <VenueLogo venue={card.venue} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight">
                {VENUE_NAMES[card.venue]}
              </p>
              <p className="truncate font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                {card.note}
              </p>
            </div>
          </>
        );
        const className = cn(
          "flex items-center gap-2.5 border px-3 py-2.5 transition-colors",
          selected
            ? "border-signal/60 bg-signal/10"
            : "border-border bg-card/40 hover:border-signal/40",
          disabled && "cursor-not-allowed opacity-60 hover:border-border"
        );
        if (disabled) {
          return (
            <div
              key={card.venue}
              className={className}
              title={card.proposed ? "Proposed integration" : "Integration planned"}
            >
              {body}
            </div>
          );
        }
        return (
          <Link
            key={card.venue}
            href={venueHref(card.venue, q)}
            scroll={false}
            className={className}
          >
            {body}
          </Link>
        );
      })}
    </div>
  );
}
