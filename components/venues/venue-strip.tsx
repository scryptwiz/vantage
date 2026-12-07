import Link from "next/link";
import { VENUE_NAMES, VenueLogo } from "@/components/venues/venue-logo";
import { cn } from "@/lib/utils";
import type { TerminalVenue } from "@/types/market";

const CARDS: Array<{ venue: TerminalVenue; note: string; planned?: boolean }> = [
  { venue: "polymarket", note: "Market venue · Polygon" },
  { venue: "jupiter", note: "Market venue · Solana" },
  { venue: "predict", note: "pm-AMM · Solana devnet" },
  { venue: "world", note: "Planned", planned: true },
];

export function VenueStrip({ active }: { active: TerminalVenue }) {
  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {CARDS.map((card) => {
        const selected = card.venue === active;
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
          card.planned && "cursor-not-allowed opacity-60 hover:border-border"
        );
        if (card.planned) {
          return (
            <div key={card.venue} className={className} title="Integration planned">
              {body}
            </div>
          );
        }
        return (
          <Link
            key={card.venue}
            href={card.venue === "polymarket" ? "/intelligence" : `/intelligence?venue=${card.venue}`}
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
