import { PublicKey } from "@solana/web3.js";
import { PortfolioClient } from "@/components/portfolio/portfolio-client";

export const metadata = { title: "Portfolio · Vantage" };

function parseReview(params: { pda?: string; side?: string; usd?: string }) {
  if (!params.pda) return null;
  try {
    new PublicKey(params.pda);
  } catch {
    return null;
  }
  const usd = Number(params.usd);
  return {
    pda: params.pda,
    side: params.side === "no" ? ("no" as const) : ("yes" as const),
    usd: Number.isFinite(usd) && usd > 0 ? Math.min(usd, 10_000) : 10,
  };
}

export default async function PortfolioPage({
  searchParams,
}: {
  searchParams: Promise<{ pda?: string; side?: string; usd?: string }>;
}) {
  const review = parseReview(await searchParams);
  return (
    <div className="flex flex-col">
      <div className="border-b border-border px-4 py-4 md:px-6">
        <h1 className="text-lg font-semibold tracking-tight">Portfolio</h1>
        <p className="text-xs text-muted-foreground">
          Your devnet wallet, PREDICT positions, and trades signed from Vantage
        </p>
      </div>
      <div className="mx-auto w-full max-w-4xl px-4 py-4 md:px-6">
        <PortfolioClient review={review} />
      </div>
    </div>
  );
}
