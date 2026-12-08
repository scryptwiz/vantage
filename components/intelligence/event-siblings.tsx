import Link from "next/link";
import { fetchPolymarketEventOpenMarkets } from "@/lib/adapters/polymarket";
import { caseHref } from "@/lib/venues";
import { cn } from "@/lib/utils";

function cents(p: number | null | undefined) {
  if (p == null || !Number.isFinite(p)) return "—";
  return `${Math.round(p * 100)}¢`;
}

/** Other open legs under the same parent event (e.g. Draw · Man City). */
export async function EventSiblings({
  eventSlug,
  currentId,
  eventTitle,
}: {
  eventSlug: string | null;
  currentId: string;
  eventTitle: string | null;
}) {
  if (!eventSlug) return null;
  let siblings: Awaited<ReturnType<typeof fetchPolymarketEventOpenMarkets>> = [];
  try {
    siblings = await fetchPolymarketEventOpenMarkets(eventSlug);
  } catch {
    return null;
  }
  const others = siblings.filter((m) => m.market_meta?.contract_id !== currentId);
  if (others.length === 0) return null;

  return (
    <section className="mt-5 border border-border bg-card/30">
      <header className="border-b border-border px-3 py-2">
        <h2 className="font-mono text-[11px] uppercase tracking-wide text-signal">
          Other markets in this event
        </h2>
        <p className="mt-0.5 text-[11px] text-muted-foreground">
          {eventTitle ?? "Same match / series"} · {others.length + 1} markets total
        </p>
      </header>
      <ul>
        {others.map((m) => {
          const id = m.market_meta?.contract_id ?? "";
          const label =
            m.market_meta?.group_item_title?.trim() || m.headline;
          return (
            <li key={id} className="border-b border-border last:border-b-0">
              <Link
                href={caseHref(id, eventSlug)}
                className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-muted/50"
              >
                <span className="min-w-0 truncate text-sm tracking-tight">{label}</span>
                <span
                  className={cn(
                    "shrink-0 font-mono text-xs tabular-nums",
                    "text-up"
                  )}
                >
                  {cents(m.market_meta?.yes_price)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
