import { MarketsSkeleton } from "@/components/intelligence/markets-skeleton";

export default function MarketsLoading() {
  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-3 border-b border-border px-4 py-4 md:flex-row md:items-center md:justify-between md:px-6">
        <h1 className="text-lg font-semibold tracking-tight">Markets</h1>
        <div className="flex flex-col items-start gap-2 md:items-end">
          <div className="h-14" aria-hidden />
          <p className="min-w-40 font-mono text-xs text-transparent">
            0 events · 0 outcomes
          </p>
        </div>
      </div>
      <MarketsSkeleton />
    </div>
  );
}
