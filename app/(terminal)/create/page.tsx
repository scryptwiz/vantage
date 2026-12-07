import { Suspense } from "react";
import { CreateMarketClient } from "@/components/create/create-market-client";
import { MarketsSkeleton } from "@/components/intelligence/markets-skeleton";
import { loadMarketsPageLive } from "@/lib/markets-feed";
import { listMirroredMarkets } from "@/lib/venues";

export const metadata = { title: "Create market · Vantage" };

async function CreateBody() {
  const [page, mirrors] = await Promise.all([
    loadMarketsPageLive({ offset: 0, limit: 24, category: "all" }),
    listMirroredMarkets(),
  ]);
  const mirroredPdas: Record<string, string> = {};
  for (const m of mirrors) {
    if (!m.resolved) mirroredPdas[m.condition_id.toLowerCase()] = m.market_pda;
  }
  return (
    <CreateMarketClient
      initialGroups={page.groups}
      mirroredPdas={mirroredPdas}
    />
  );
}

export default function CreateMarketPage() {
  return (
    <div className="flex flex-col">
      <div className="border-b border-border px-4 py-4 md:px-6">
        <h1 className="text-lg font-semibold tracking-tight">Create market</h1>
        <p className="text-xs text-muted-foreground">
          Pick a Polymarket contract, review the details, then Launch on Solana
          (PREDICT / pm-AMM devnet).
        </p>
      </div>
      <Suspense fallback={<MarketsSkeleton />}>
        <CreateBody />
      </Suspense>
    </div>
  );
}
