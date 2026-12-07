import { cn } from "@/lib/utils";
import type { TerminalVenue } from "@/types/market";

const STYLES: Record<TerminalVenue, { mark: string; className: string }> = {
  polymarket: { mark: "P", className: "bg-[#2E5CFF] text-white" },
  jupiter: { mark: "J", className: "bg-[#C7F284] text-[#0B1B12]" },
  predict: { mark: "0|1", className: "bg-[#F4F1E8] text-[#0F7B5F] text-[9px]" },
  world: { mark: "W", className: "bg-gradient-to-br from-[#FF7A59] via-[#9B5CFF] to-[#36C5F0] text-white" },
};

export function VenueLogo({
  venue,
  className,
}: {
  venue: TerminalVenue;
  className?: string;
}) {
  const s = STYLES[venue];
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center font-mono text-xs font-semibold",
        s.className,
        className
      )}
    >
      {s.mark}
    </span>
  );
}

export const VENUE_NAMES: Record<TerminalVenue, string> = {
  polymarket: "Polymarket",
  jupiter: "Jupiter",
  predict: "PREDICT",
  world: "World",
};
