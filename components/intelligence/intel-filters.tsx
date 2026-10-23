import Link from "next/link";
import { CATEGORY_LABELS, MARKET_CATEGORIES } from "@/lib/classify-category";
import { cn } from "@/lib/utils";

export function IntelFilters({
  category,
  searchActive = false,
}: {
  category: string;
  /** When true, no category chip looks selected (search replaced the list). */
  searchActive?: boolean;
}) {
  return (
    <nav
      aria-label="Market categories"
      className="-mx-4 overflow-x-auto overscroll-x-contain px-4 [scrollbar-width:none] md:-mx-6 md:px-6 [&::-webkit-scrollbar]:hidden"
    >
      <div className="flex w-max flex-nowrap items-center gap-1">
        <Link
          href="/intelligence"
          scroll={false}
          className={cn(
            "shrink-0 px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide transition-colors",
            !searchActive && category === "all"
              ? "bg-ink text-paper"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          All
        </Link>
        {MARKET_CATEGORIES.map((cat) => {
          const active = !searchActive && category === cat;
          return (
            <Link
              key={cat}
              href={`/intelligence?category=${cat}`}
              scroll={false}
              className={cn(
                "shrink-0 whitespace-nowrap px-2.5 py-1 font-mono text-[11px] uppercase tracking-wide transition-colors",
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
    </nav>
  );
}
