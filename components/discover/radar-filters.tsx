"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

const filters = [
  { id: "all", label: "All moves" },
  { id: "edges", label: "Edges only" },
  { id: "traps", label: "Possible traps" },
] as const;

export function RadarFilters() {
  const router = useRouter();
  const params = useSearchParams();
  const sector = params.get("sector");
  const view = params.get("view") ?? "all";

  function setView(next: string) {
    const q = new URLSearchParams();
    if (sector) q.set("sector", sector);
    if (next !== "all") q.set("view", next);
    const qs = q.toString();
    router.push(qs ? `/discover?${qs}` : "/discover");
  }

  return (
    <div className="flex flex-wrap gap-1">
      {filters.map((filter) => {
        const active = view === filter.id;
        return (
          <button
            key={filter.id}
            type="button"
            onClick={() => setView(filter.id)}
            className={cn(
              "px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide transition-colors",
              active
                ? "bg-ink text-paper"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {filter.label}
          </button>
        );
      })}
    </div>
  );
}
