import Link from "next/link";

export function CaseSkeleton() {
  return (
    <div className="flex flex-col">
      <p className="sr-only">Loading market</p>
      <div className="border-b border-border px-4 py-5 md:px-6">
        <Link
          href="/intelligence"
          className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground"
        >
          ← Markets
        </Link>
        <div aria-hidden>
          <div className="mt-4 h-3 w-40 bg-muted" />
          <div className="mt-3 h-8 w-2/3 max-w-3xl bg-muted" />
          <div className="mt-2 h-10 max-w-2xl bg-muted" />
          <div className="mt-6 grid max-w-lg grid-cols-2 gap-3">
            <div className="h-[7.5rem] border border-border bg-muted/40" />
            <div className="h-[7.5rem] border border-border bg-muted/40" />
          </div>
          <div className="mt-4 h-8 w-48 bg-muted" />
        </div>
      </div>
      <div className="h-72 border-b border-border bg-muted/20" aria-hidden />
    </div>
  );
}
