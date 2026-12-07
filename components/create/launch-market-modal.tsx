"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CreateMarketCandidate } from "@/components/create/types";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { VenueLogo } from "@/components/venues/venue-logo";
import { categoryLabel } from "@/lib/classify-category";
import { formatEndsIn, formatMarketDateTime } from "@/lib/format-market-time";
import { predictHref } from "@/lib/venues";

function cents(p: number | null) {
  if (p == null || !Number.isFinite(p)) return "—";
  return `${(p * 100).toFixed(p < 0.1 || p > 0.9 ? 1 : 0)}¢`;
}

function vol(v: number | null) {
  if (v == null || !Number.isFinite(v) || v <= 0) return "—";
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return v.toFixed(0);
}

export function LaunchMarketModal({
  open,
  onOpenChange,
  market,
  alreadyMirroredPda,
  onLaunched,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  market: CreateMarketCandidate | null;
  alreadyMirroredPda?: string | null;
  onLaunched?: (conditionId: string, marketPda: string) => void;
}) {
  const router = useRouter();
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    marketPda: string;
    explorerUrl?: string;
    existing?: boolean;
  } | null>(null);

  const livePda = result?.marketPda ?? alreadyMirroredPda ?? null;
  const ends = market
    ? formatEndsIn(market.endAt, Date.now(), { stillOpen: true })
    : null;
  const endsAt = market ? formatMarketDateTime(market.endAt) : null;

  async function launch() {
    if (!market) return;
    setLaunching(true);
    setError(null);
    try {
      const res = await fetch("/api/solana/mirror", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          conditionId: market.conditionId,
          eventSlug: market.eventSlug,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        marketPda?: string;
        explorerUrl?: string;
        existing?: boolean;
      };
      if (!res.ok || !data.ok || !data.marketPda) {
        setError(data.error ?? "Launch failed");
        return;
      }
      setResult({
        marketPda: data.marketPda,
        explorerUrl: data.explorerUrl,
        existing: data.existing,
      });
      onLaunched?.(market.conditionId, data.marketPda);
      router.refresh();
    } catch {
      setError("Launch failed");
    } finally {
      setLaunching(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setError(null);
          setResult(null);
        }
        onOpenChange(next);
      }}
    >
      <DialogPopup>
        {market ? (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-wide text-signal">
                  Create market · PREDICT
                </p>
                <DialogTitle className="mt-1 text-base font-semibold tracking-tight">
                  {market.title}
                </DialogTitle>
                <DialogDescription className="mt-1 text-xs text-muted-foreground">
                  Mirror this Polymarket contract onto Solana pm-AMM (devnet) so
                  you can trade it in-app.
                </DialogDescription>
              </div>
              <DialogClose
                className="shrink-0 px-2 py-1 font-mono text-[10px] uppercase tracking-wide text-muted-foreground hover:text-foreground"
                aria-label="Close"
              >
                Close
              </DialogClose>
            </div>

            <div className="space-y-4 px-4 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <VenueLogo venue="polymarket" className="size-6" />
                <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                  →
                </span>
                <VenueLogo venue="predict" className="size-6" />
                <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                  {categoryLabel(market.category)}
                </span>
              </div>

              {market.eventTitle && market.eventTitle !== market.title ? (
                <p className="text-sm text-muted-foreground">{market.eventTitle}</p>
              ) : null}

              {market.summary ? (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {market.summary}
                </p>
              ) : null}

              <dl className="grid grid-cols-2 gap-3 border border-border bg-muted/20 p-3 font-mono text-xs">
                <div>
                  <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Yes
                  </dt>
                  <dd className="mt-0.5 text-lg tabular-nums text-up">
                    {cents(market.yesPrice)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    No
                  </dt>
                  <dd className="mt-0.5 text-lg tabular-nums text-down">
                    {cents(market.noPrice)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Vol 24h
                  </dt>
                  <dd className="mt-0.5 tabular-nums">{vol(market.volume24h)}</dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                    Ends
                  </dt>
                  <dd className="mt-0.5">
                    {ends ?? endsAt ?? "TBD"}
                    {endsAt && ends ? (
                      <span className="mt-0.5 block text-[10px] normal-case tracking-normal text-muted-foreground">
                        {endsAt}
                      </span>
                    ) : null}
                  </dd>
                </div>
              </dl>

              <ul className="space-y-1.5 font-mono text-[11px] text-muted-foreground">
                <li>· Seeded at Polymarket YES price on PREDICT</li>
                <li>· PREDICT lifetime ≤ Polymarket end (7d if end is past)</li>
                <li>· Swap fee 2% · 50% creator / 50% protocol</li>
                <li>· Create paid by Vantage authority (devnet SOL)</li>
              </ul>

              {error ? (
                <p className="border border-down/40 bg-down/10 px-3 py-2 text-sm text-down">
                  {error}
                </p>
              ) : null}

              {livePda ? (
                <div className="border border-signal/40 bg-signal/10 px-3 py-3">
                  <p className="font-mono text-[11px] uppercase tracking-wide text-signal">
                    {result?.existing || alreadyMirroredPda
                      ? "Already live on Solana"
                      : "Live on Solana devnet"}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Link
                      href={predictHref(livePda)}
                      className="bg-signal px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-signal-foreground hover:opacity-90"
                      onClick={() => onOpenChange(false)}
                    >
                      Open PREDICT market →
                    </Link>
                    {result?.explorerUrl ? (
                      <a
                        href={result.explorerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="border border-border px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground hover:text-foreground"
                      >
                        Solscan ↗
                      </a>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3">
              {market.polymarketUrl ? (
                <a
                  href={market.polymarketUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground hover:text-signal"
                >
                  View on Polymarket ↗
                </a>
              ) : (
                <span />
              )}
              {!livePda ? (
                <button
                  type="button"
                  onClick={launch}
                  disabled={launching || market.closed || !market.endAt}
                  className="bg-signal px-4 py-2 font-mono text-[11px] uppercase tracking-wide text-signal-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {launching ? "Launching…" : "Launch on Solana"}
                </button>
              ) : (
                <DialogClose className="border border-border px-4 py-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground hover:text-foreground">
                  Done
                </DialogClose>
              )}
            </div>
          </>
        ) : null}
      </DialogPopup>
    </Dialog>
  );
}
