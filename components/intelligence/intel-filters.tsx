import Link from "next/link";
import { CATEGORY_LABELS, MARKET_CATEGORIES } from "@/lib/classify-category";
import { cn } from "@/lib/utils";

export function IntelFilters({ category }: { category: string }) {
  return (
    <div className="flex flex-wrap gap-1">
      <Link
        href="/intelligence"
        scroll={false}
        className={cn(
          "px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide transition-colors",
          category === "all"
            ? "bg-ink text-paper"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        )}
      >
        All
      </Link>
      {MARKET_CATEGORIES.map((cat) => {
        const active = category === cat;
        return (
          <Link
            key={cat}
            href={`/intelligence?category=${cat}`}
            scroll={false}
            className={cn(
              "px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide transition-colors",
              active
                ? "bg-ink text-paper"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            {CATEGORY_LABELS[cat]}
          </Link>
        );
      })}
    </div>
  );
}
