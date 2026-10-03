"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import type { NavSector } from "@/types/market";

export function SectorRail({ sectors }: { sectors: NavSector[] }) {
  const searchParams = useSearchParams();
  const active = searchParams.get("sector") ?? "all";

  return (
    <nav
      aria-label="Sectors"
      className="flex h-full min-h-0 flex-1 gap-1 overflow-x-auto scrollbar-none bg-sidebar px-2 py-2 md:flex-col md:overflow-y-auto md:px-0 md:py-3"
    >
      {sectors.map((sector) => {
        const href =
          sector.id === "all" ? "/discover" : `/discover?sector=${sector.id}`;
        const isActive = active === sector.id;
        return (
          <Link
            key={sector.id}
            href={href}
            className={cn(
              "whitespace-nowrap px-3 py-1.5 text-sm transition-colors md:rounded-none md:border-l-2 md:border-transparent md:px-4",
              isActive
                ? "bg-accent font-medium text-signal md:border-signal"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {sector.label}
          </Link>
        );
      })}
    </nav>
  );
}
