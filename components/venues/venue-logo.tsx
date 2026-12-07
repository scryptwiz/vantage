import { cn } from "@/lib/utils";
import type { TerminalVenue } from "@/types/market";

const LOGOS: Record<TerminalVenue, { src: string; alt: string }> = {
  polymarket: { src: "/venues/polymarket.png", alt: "Polymarket" },
  jupiter: { src: "/venues/jupiter.svg", alt: "Jupiter" },
  predict: { src: "/venues/predict.svg", alt: "PREDICT" },
  kash: { src: "/venues/kash.svg", alt: "Kash" },
  world: { src: "/venues/world.svg", alt: "World" },
};

export function VenueLogo({
  venue,
  className,
}: {
  venue: TerminalVenue;
  className?: string;
}) {
  const logo = LOGOS[venue];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={logo.src}
      alt={logo.alt}
      width={28}
      height={28}
      className={cn("size-7 shrink-0 rounded-[6px]", className)}
    />
  );
}

export const VENUE_NAMES: Record<TerminalVenue, string> = {
  polymarket: "Polymarket",
  jupiter: "Jupiter",
  predict: "PREDICT",
  kash: "Kash",
  world: "World",
};
