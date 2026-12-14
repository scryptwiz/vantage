"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatRelativeTime } from "@/lib/data";
import {
  TARGET_VENUE_LABELS,
  type ProposedMarket,
} from "@/lib/proposed-markets";
import {
  clearWalletProof,
  getWalletProofHeaders,
} from "@/lib/solana/wallet-proof-client";
import {
  isKashMarketId,
  kashMarketUrl,
  kashRequestUrl,
  parseKashRequestId,
} from "@/lib/adapters/kash";
import { kashHref, predictHref } from "@/lib/venues";
import { cn } from "@/lib/utils";

export function MyMarketsClient() {
  const { publicKey, signMessage } = useWallet();
  const { setVisible } = useWalletModal();
  const [rows, setRows] = useState<ProposedMarket[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wallet = publicKey?.toBase58() ?? null;
  const signMessageRef = useRef(signMessage);
  signMessageRef.current = signMessage;

  const refresh = useCallback(async () => {
    if (!wallet) {
      setRows([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const headers = await getWalletProofHeaders(
        wallet,
        signMessageRef.current ?? undefined
      );
      const res = await fetch("/api/markets/propose", {
        cache: "no-store",
        headers,
      });
      const json = (await res.json()) as
        | { ok: true; markets: ProposedMarket[] }
        | { ok: false; error?: string };
      if (!json.ok) throw new Error(json.error ?? "Could not load markets");
      setRows(json.markets);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load markets");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [wallet]);

  useEffect(() => {
    if (!wallet) {
      clearWalletProof();
      setRows([]);
      return;
    }
    void refresh();
  }, [wallet, refresh]);

  if (!publicKey) {
    return (
      <div className="px-4 py-12 text-center md:px-6">
        <p className="text-sm text-muted-foreground">
          Connect the wallet you used to create markets. Each wallet only sees
          its own drafts and launches.
        </p>
        <button
          type="button"
          onClick={() => setVisible(true)}
          className="mt-4 inline-block bg-signal px-4 py-2 font-mono text-[11px] uppercase tracking-wide text-signal-foreground hover:opacity-90"
        >
          Connect wallet
        </button>
      </div>
    );
  }

  if (loading && rows.length === 0) {
    return (
      <p className="px-4 py-10 font-mono text-sm text-muted-foreground md:px-6">
        Loading your markets…
      </p>
    );
  }

  if (error) {
    return (
      <p className="px-4 py-10 text-sm text-down md:px-6">{error}</p>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="px-4 py-12 text-center md:px-6">
        <p className="text-sm text-muted-foreground">
          No markets created with this wallet yet. Open Create market and fill
          in the draft form.
        </p>
        <Link
          href="/create"
          className="mt-4 inline-block bg-signal px-4 py-2 font-mono text-[11px] uppercase tracking-wide text-signal-foreground hover:opacity-90"
        >
          Create market →
        </Link>
      </div>
    );
  }

  const drafts = rows.filter((r) => r.status === "draft" || r.status === "staged");
  const launched = rows.filter((r) => r.status === "launched");

  return (
    <div className="flex flex-col">
      <div className="border-b border-border px-4 py-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground md:px-6">
        {drafts.length} staged · {launched.length} launched · {rows.length} total
        {" · "}
        {publicKey.toBase58().slice(0, 4)}…{publicKey.toBase58().slice(-4)}
      </div>
      <ul>
        {rows.map((m) => (
          <ProposedRow key={m.id} market={m} />
        ))}
      </ul>
    </div>
  );
}

function ProposedRow({ market }: { market: ProposedMarket }) {
  return (
    <li className="border-b border-border">
      <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between md:px-6">
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
            {TARGET_VENUE_LABELS[market.target_venue]} · {market.status}
            {" · "}
            {formatRelativeTime(market.created_at)} ago
          </p>
          <p className="mt-1 text-sm font-medium tracking-tight">{market.question}</p>
          {market.source_headline ? (
            market.source_url ? (
              <a
                href={market.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 block truncate text-xs text-muted-foreground hover:text-signal"
              >
                From · {market.source_headline}
              </a>
            ) : (
              <p className="mt-1 truncate text-xs text-muted-foreground">
                From · {market.source_headline}
              </p>
            )
          ) : null}
          {market.resolution_notes ? (
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {market.resolution_notes}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
          <span
            className={cn(
              "font-mono text-[10px] uppercase tracking-wide",
              market.status === "launched" ? "text-signal" : "text-muted-foreground"
            )}
          >
            {market.status}
          </span>
          {market.market_pda && market.target_venue === "kash" ? (
            (() => {
              const requestId = parseKashRequestId(market.market_pda);
              if (requestId) {
                return (
                  <a
                    href={kashRequestUrl(requestId)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-[11px] uppercase tracking-wide text-signal hover:underline"
                  >
                    Review on Kash ↗
                  </a>
                );
              }
              if (isKashMarketId(market.market_pda)) {
                return (
                  <div className="flex flex-col items-start gap-1 sm:items-end">
                    <Link
                      href={kashHref(market.market_pda)}
                      className="font-mono text-[11px] uppercase tracking-wide text-signal hover:underline"
                    >
                      Open case →
                    </Link>
                    <a
                      href={kashMarketUrl(market.market_pda)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground hover:text-signal"
                    >
                      Open on Kash ↗
                    </a>
                  </div>
                );
              }
              return (
                <a
                  href={kashRequestUrl(market.market_pda)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[11px] uppercase tracking-wide text-signal hover:underline"
                >
                  Review on Kash ↗
                </a>
              );
            })()
          ) : market.market_pda ? (
            <Link
              href={predictHref(market.market_pda)}
              className="font-mono text-[11px] uppercase tracking-wide text-signal hover:underline"
            >
              Open live →
            </Link>
          ) : null}
        </div>
      </div>
    </li>
  );
}
