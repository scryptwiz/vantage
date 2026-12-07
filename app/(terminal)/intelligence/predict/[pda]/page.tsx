import Link from "next/link";
import { notFound } from "next/navigation";
import { TradePreview } from "@/components/intelligence/trade-preview";
import { VenueLogo } from "@/components/venues/venue-logo";
import { getPmAmmMarkets } from "@/lib/adapters/pm-amm";
import { formatMarketDateTime } from "@/lib/format-market-time";
import { explorerAccountUrl } from "@/lib/solana/connection";
import { caseHref, getMirrorByPda } from "@/lib/venues";

export default async function PredictMarketPage({
  params,
}: {
  params: Promise<{ pda: string }>;
}) {
  const { pda: rawPda } = await params;
  const pda = decodeURIComponent(rawPda);
  const [markets, mirror] = await Promise.all([
    getPmAmmMarkets([pda]).catch(() => new Map()),
    getMirrorByPda(pda),
  ]);
  const market = markets.get(pda);
  if (!market) notFound();

  const open = !market.resolved && market.secondsLeft > 0;
  const ends = formatMarketDateTime(new Date(market.endTs * 1000).toISOString());

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 px-4 py-5 md:px-6">
      <Link
        href="/intelligence?venue=predict"
        className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground hover:text-signal"
      >
        ← PREDICT markets
      </Link>
      <div className="flex items-start gap-3">
        <VenueLogo venue="predict" className="mt-1" />
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wide text-signal">
            PREDICT pm-AMM · Solana devnet
            {mirror ? " · Mirrored from Polymarket" : ""}
          </p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight md:text-2xl">{market.name}</h1>
          <p className="mt-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            {market.resolved
              ? `Resolved ${market.winner?.toUpperCase() ?? ""}`
              : open
                ? `Ends ${ends ?? "—"}`
                : "Expired · awaiting resolution"}
          </p>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="border border-border bg-card/40 px-3 py-3 font-mono text-xs">
          <h2 className="text-[11px] uppercase tracking-wide text-muted-foreground">Pool</h2>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <dt className="text-muted-foreground">YES price</dt>
            <dd className="text-right text-up">{(market.price * 100).toFixed(1)}¢</dd>
            <dt className="text-muted-foreground">NO price</dt>
            <dd className="text-right text-down">{((1 - market.price) * 100).toFixed(1)}¢</dd>
            <dt className="text-muted-foreground">Curve</dt>
            <dd className="text-right">Paradigm pm-AMM · 2% fee</dd>
            <dt className="text-muted-foreground">Account</dt>
            <dd className="truncate text-right">
              <a
                href={explorerAccountUrl(market.pda)}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-signal/50 underline-offset-2 hover:text-signal"
              >
                {market.pda.slice(0, 6)}…{market.pda.slice(-6)} ↗
              </a>
            </dd>
          </dl>
          {mirror ? (
            <p className="mt-3 border-t border-border pt-3 text-[11px] leading-relaxed text-muted-foreground">
              Resolves from the Polymarket outcome via the Vantage resolver.{" "}
              <Link href={caseHref(mirror.condition_id, mirror.event_slug)} className="text-signal hover:underline">
                Open intelligence →
              </Link>
            </p>
          ) : null}
        </section>

        {open ? (
          <TradePreview
            yesLabel="Yes"
            noLabel="No"
            polymarket={{ yesPrice: null, noPrice: null, yesToken: null, noToken: null, url: null }}
            jupiter={null}
            predict={{ pda: market.pda, price: market.price, url: market.url }}
            launch={null}
          />
        ) : (
          <p className="border border-border bg-card/40 px-3 py-3 text-sm text-muted-foreground">
            Trading is closed for this market.
          </p>
        )}
      </div>
    </div>
  );
}
