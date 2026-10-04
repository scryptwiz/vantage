"use client";

import { usePathname } from "next/navigation";
import { SectorRail } from "@/components/shell/sector-rail";
import type { NavSector } from "@/types/market";

export function ConditionalSectorRail({ sectors }: { sectors: NavSector[] }) {
  const pathname = usePathname();
  if (!pathname.startsWith("/discover")) return null;

  return (
    <aside className="flex min-h-0 shrink-0 flex-col border-b border-sidebar-border bg-sidebar md:h-full md:w-44 md:self-stretch md:border-r md:border-b-0">
      <SectorRail sectors={sectors} />
    </aside>
  );
}
