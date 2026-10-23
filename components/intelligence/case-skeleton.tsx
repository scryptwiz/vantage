import Link from "next/link";

export function CaseSkeleton() {
  return (
    <div className="flex flex-col lg:grid lg:min-h-[calc(100vh-3rem)] lg:grid-cols-[1.1fr_0.9fr]">
      <p className="sr-only">Loading market</p>
      <div className="border-border lg:border-r">
        <div className="border-b border-border px-4 py-4 md:px-5">
          <Link
            href="/intelligence"
            className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground"
          >
            ← Markets
          </Link>
          <div aria-hidden>
            <div className="mt-3 h-3 w-40 bg-muted" />
            <div className="mt-2 h-7 w-3/4 bg-muted" />
            <div className="mt-2 h-3 w-56 bg-muted" />
            <div className="mt-3 h-12 w-full bg-muted/80" />
            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="h-24 border border-border bg-muted/40" />
              <div className="h-24 border border-border bg-muted/40" />
            </div>
            <div className="mt-3 h-8 w-44 bg-muted" />
          </div>
        </div>
        <div className="h-40 bg-muted/20 md:h-56" aria-hidden />
      </div>
      <aside className="border-t border-border px-4 py-4 md:px-5 lg:border-t-0" aria-hidden>
        <div className="h-3 w-28 bg-muted" />
        <div className="mt-4 h-8 w-40 bg-muted" />
        <div className="mt-4 h-24 border border-border bg-muted/30" />
      </aside>
    </div>
  );
}
