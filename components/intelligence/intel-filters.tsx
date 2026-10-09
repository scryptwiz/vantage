"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { MARKET_CATEGORIES } from "@/lib/classify-category";
import { cn } from "@/lib/utils";

export function IntelFilters() {
  const router = useRouter();
  const params = useSearchParams();
  const category = params.get("category") ?? "all";

  function setCategory(next: string) {
    const qs = new URLSearchParams();
    if (next !== "all") qs.set("category", next);
    const q = qs.toString();
    router.push(q ? `/intelligence?${q}` : "/intelligence");
  }

  return (
    <div className="flex flex-wrap gap-1">
      <button
        type="button"
        onClick={() => setCategory("all")}
        className={cn(
          "px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide transition-colors",
          category === "all"
            ? "bg-ink text-paper"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        )}
      >
        All
      </button>
      {MARKET_CATEGORIES.map((cat) => {
        const active = category === cat;
        return (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={cn(
              "px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide transition-colors",
              active
                ? "bg-ink text-paper"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {cat}
          </button>
        );
      })}
    </div>
  );
}
