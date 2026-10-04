"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

const filters = [
  { id: "all", label: "All" },
  { id: "edges", label: "Edges" },
  { id: "traps", label: "Traps" },
  { id: "related", label: "Related" },
] as const;

export function IntelFilters() {
  const router = useRouter();
  const params = useSearchParams();
  const view = params.get("view") ?? "all";

  function setView(next: string) {
    router.push(next === "all" ? "/intelligence" : `/intelligence?view=${next}`);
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
