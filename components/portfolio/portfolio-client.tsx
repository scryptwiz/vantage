"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { PublicKey } from "@solana/web3.js";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { PortfolioPosition, PortfolioResponse } from "@/app/api/portfolio/route";
import { explorerTxUrl } from "@/lib/solana/connection";
import { cn } from "@/lib/utils";

function tradedKey(wallet: string) {
  return `vantage:predict:pdas:${wallet}`;
}

function tradedPdas(wallet: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(tradedKey(wallet)) ?? "[]") as string[];
  } catch {
    return [];
  }
}

function rememberPda(wallet: string, pda: string) {
  try {
    const next = [pda, ...tradedPdas(wallet).filter((p) => p !== pda)].slice(0, 40);
    localStorage.setItem(tradedKey(wallet), JSON.stringify(next));
  } catch {
    // storage unavailable
  }
}

function cents(p: number) {
  return `${(p * 100).toFixed(1)}¢`;
}

function money(v: number) {
  return v.toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

type Review = { pda: string; side: "yes" | "no"; usd: number };

type MarketPayload = {
  ok: true;
  market: {
    pda: string;
    name: string;
    price: number;
    secondsLeft: number;
    resolved: boolean;
    winner: "yes" | "no" | null;
    url: string;
    liquidityUsdc?: number;
    emptyPool?: boolean;
  };
  quote: { contracts: number; avgPrice: number; fee: number; minOut: number } | null;
};

export function PortfolioClient({ review }: { review: Review | null }) {
  const { publicKey } = useWallet();
  const { setVisible } = useWalletModal();

  const [data, setData] = useState<PortfolioResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [faucetMsg, setFaucetMsg] = useState<string | null>(null);
  const [faucetBusy, setFaucetBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!publicKey) return;
    setLoading(true);
    setLoadError(null);
    try {
      const wallet = publicKey.toBase58();
      const pdas = [...new Set([...(review ? [review.pda] : []), ...tradedPdas(wallet)])];
      const res = await fetch(
        `/api/portfolio?wallet=${wallet}&pdas=${encodeURIComponent(pdas.join(","))}`,
        { cache: "no-store" }
      );
      const json = (await res.json()) as PortfolioResponse | { ok: false; error: string };
      if (!json.ok) throw new Error(json.error);
      setData(json);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load portfolio");
    } finally {
      setLoading(false);
    }
  }, [publicKey, review]);

  useEffect(() => {
    if (publicKey) void refresh();
    else setData(null);
  }, [publicKey, refresh]);

  async function claimFaucet() {
    if (!publicKey) return;
    setFaucetBusy(true);
    setFaucetMsg(null);
    try {
      const res = await fetch("/api/solana/faucet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wallet: publicKey.toBase58() }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string };
      setFaucetMsg(
        json.ok ? "Test mUSDC sent — balance updates in a few seconds" : (json.error ?? "Faucet failed")
      );
      if (json.ok) setTimeout(() => void refresh(), 4_000);
    } catch {
      setFaucetMsg("Faucet unreachable");
    } finally {
      setFaucetBusy(false);
    }
  }

  if (!publicKey) {
    return (
      <div className="flex flex-col gap-4">
        {review ? (
          <TradeReview review={review} canSign={false} balances={null} onDone={refresh} />
        ) : null}
        <section className="border border-border bg-card/40 px-4 py-6 text-center">
          <p className="text-sm text-muted-foreground">
            Connect a Solana wallet (Phantom, Solflare, Backpack) set to devnet to see balances and
            sign trades.
          </p>
          <button
            type="button"
            onClick={() => setVisible(true)}
            className="mt-3 border border-signal bg-signal px-4 py-2 font-mono text-[11px] uppercase tracking-wide text-ink hover:opacity-90"
          >
            Connect wallet
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat label="mUSDC (devnet)" value={data ? money(data.musdc) : "—"} />
        <Stat label="SOL (devnet)" value={data ? data.sol.toFixed(4) : "—"} />
        <Stat
          label="Open positions"
          value={data ? String(data.positions.filter((p) => !p.resolved).length) : "—"}
        />
      </section>
      {data && data.sol < 0.01 ? (
        <p className="border border-down/40 bg-down/10 px-3 py-2 text-xs text-down">
          This wallet has almost no SOL on <strong>Solana Devnet</strong>. Trades
          are not on mainnet — switch Phantom to Devnet and use the Solana faucet.
          A mainnet balance of 2.5 SOL will not pay this fee.
        </p>
      ) : null}

      <section className="flex flex-wrap items-center gap-3 border border-border bg-card/40 px-3 py-2.5">
        <button
          type="button"
          onClick={() => void claimFaucet()}
          disabled={faucetBusy}
          className="border border-signal/60 px-3 py-1.5 font-mono text-[11px] uppercase tracking-wide text-signal hover:bg-signal/10 disabled:opacity-50"
        >
          {faucetBusy ? "Requesting…" : "Get test mUSDC"}
        </button>
        <a
          href="https://faucet.solana.com"
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground hover:text-signal"
        >
          Devnet SOL faucet ↗
        </a>
        <button
          type="button"
          onClick={() => void refresh()}
          className="ml-auto font-mono text-[11px] uppercase tracking-wide text-muted-foreground hover:text-signal"
        >
          {loading ? "Refreshing…" : "Refresh"}
        </button>
        {faucetMsg ? <p className="w-full text-xs text-muted-foreground">{faucetMsg}</p> : null}
        {loadError ? <p className="w-full text-xs text-down">{loadError}</p> : null}
      </section>

      {review ? (
        <TradeReview
          review={review}
          canSign
          balances={data ? { sol: data.sol, musdc: data.musdc } : null}
          onDone={refresh}
        />
      ) : null}

      <Positions positions={data?.positions ?? []} canSign onDone={refresh} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-border bg-card/40 px-3 py-2.5">
      <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-xl tabular-nums">{value}</p>
    </div>
  );
}

function TradeReview({
  review,
  canSign,
  balances,
  onDone,
}: {
  review: Review;
  canSign: boolean;
  balances: { sol: number; musdc: number } | null;
  onDone: () => Promise<void>;
}) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [side, setSide] = useState(review.side);
  const [usd, setUsd] = useState(review.usd);
  const [payload, setPayload] = useState<MarketPayload | null>(null);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [seedBusy, setSeedBusy] = useState(false);
  const [result, setResult] = useState<{ sig: string } | { error: string } | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(
          `/api/pm-amm/market?pda=${encodeURIComponent(review.pda)}&side=${side}&usd=${usd}`,
          { cache: "no-store" }
        );
        const json = (await res.json()) as MarketPayload | { ok: false; error: string };
        if (!alive) return;
        if (!json.ok) {
          setMarketError(json.error);
          setPayload(null);
          return;
        }
        setMarketError(null);
        setPayload(json);
      } catch {
        if (alive) setMarketError("Could not read market from devnet");
      }
    };
    void load();
    const t = setInterval(load, 20_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [review.pda, side, usd, reloadTick]);

  const market = payload?.market ?? null;
  const quote = payload?.quote ?? null;
  const closed = market ? market.resolved || market.secondsLeft <= 0 : false;
  const emptyPool = Boolean(market?.emptyPool);
  const lowSol = balances != null && balances.sol < 0.01;
  const lowUsdc = balances != null && balances.musdc < usd;

  function explainSignError(raw: string): string {
    if (/reject|denied|cancel/i.test(raw)) return "Signature request was rejected";
    if (/insufficient liquidity/i.test(raw)) {
      return "This PREDICT market has no pool liquidity. Seed the pool (demo), then try again.";
    }
    if (/enough sol|insufficient.*(lamport|sol)|no record of a prior credit|0x1\b|debit an account/i.test(raw)) {
      const onDevnet =
        balances != null
          ? ` Portfolio shows ${balances.sol.toFixed(4)} SOL and ${balances.musdc.toFixed(2)} mUSDC on Devnet.`
          : "";
      return `Trade runs on Solana Devnet (not mainnet). Fund this wallet on Devnet — mainnet SOL will not pay the fee.${onDevnet}`;
    }
    if (/musdc|collateral|token/i.test(raw) && /insufficient|debit/i.test(raw)) {
      return "Not enough mUSDC on Devnet — use “Get test mUSDC”.";
    }
    return raw.slice(0, 220);
  }

  async function seedPool() {
    setSeedBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/solana/seed-liquidity", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pda: review.pda }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!json.ok) {
        setResult({ error: json.error ?? "Could not seed pool" });
        return;
      }
      setResult(null);
      setReloadTick((n) => n + 1);
    } catch {
      setResult({ error: "Could not seed pool" });
    } finally {
      setSeedBusy(false);
    }
  }

  async function sign() {
    if (!wallet.publicKey || !wallet.signTransaction) return;
    if (emptyPool) {
      setResult({
        error: "Pool is empty — seed demo liquidity before trading.",
      });
      return;
    }
    if (balances != null && balances.sol < 0.01) {
      setResult({
        error: `Only ${balances.sol.toFixed(4)} SOL on Devnet. Switch Phantom to Devnet and fund via faucet.solana.com (mainnet balance does not count).`,
      });
      return;
    }
    if (balances != null && balances.musdc < usd) {
      setResult({
        error: `Need ${usd} mUSDC on Devnet (you have ${balances.musdc.toFixed(2)}). Use “Get test mUSDC”.`,
      });
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      await import("@/lib/solana/buffer-polyfill");
      const [{ AnchorProvider }, { PmAmmClient, mapAnchorError }, { MUSDC_MINT, PM_AMM_PROGRAM_ID }, { minOutput, quoteSwap }] =
        await Promise.all([
          import("@anchor-lang/core"),
          import("@pm-amm/sdk"),
          import("@/lib/solana/connection"),
          import("@/lib/pm-amm/helpers"),
        ]);
      const provider = new AnchorProvider(connection, wallet as never, { commitment: "confirmed" });
      const client = PmAmmClient.fromProvider(provider, PM_AMM_PROGRAM_ID, MUSDC_MINT);
      const pk = new PublicKey(review.pda);
      const account = await client.fetchMarket(pk);
      if (!account) throw new Error("Market not found");
      const amountMicro = Math.round(Math.max(usd, 0) * 1e6);
      const dir = side === "yes" ? "usdcToYes" : "usdcToNo";
      const q = quoteSwap(account, dir, amountMicro);
      const sig = await client.send.swap(pk, dir, amountMicro, minOutput(q));
      if (wallet.publicKey) rememberPda(wallet.publicKey.toBase58(), review.pda);
      setResult({ sig });
      await onDone();
    } catch (e) {
      try {
        const { mapAnchorError } = await import("@pm-amm/sdk");
        const mapped = mapAnchorError(e);
        if (mapped) {
          setResult({
            error: explainSignError(mapped.msg ?? mapped.name),
          });
          return;
        }
      } catch {
        // ignore
      }
      const msg = e instanceof Error ? e.message : String(e);
      setResult({ error: explainSignError(msg) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="border border-signal/40 bg-card/40">
      <header className="flex items-center justify-between border-b border-border px-3 py-2">
        <h2 className="font-mono text-[11px] uppercase tracking-wide text-signal">Review trade</h2>
        <Link
          href={`/intelligence/predict/${encodeURIComponent(review.pda)}`}
          className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground hover:text-signal"
        >
          PREDICT devnet →
        </Link>
      </header>
      <div className="grid gap-4 px-3 py-3 md:grid-cols-2">
        <div className="flex flex-col gap-3">
          <p className="text-sm font-medium tracking-tight">
            {market?.name ?? (marketError ? "—" : "Loading market…")}
          </p>
          {marketError ? <p className="text-xs text-down">{marketError}</p> : null}
          <div className="grid grid-cols-2 gap-2">
            {(["yes", "no"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSide(s)}
                className={cn(
                  "border px-3 py-2 font-mono text-xs uppercase tracking-wide",
                  side === s
                    ? s === "yes"
                      ? "border-up bg-up/15 text-up"
                      : "border-down bg-down/15 text-down"
                    : "border-border text-muted-foreground hover:bg-muted/50"
                )}
              >
                Buy {s}{" "}
                {market ? cents(s === "yes" ? market.price : 1 - market.price) : ""}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 border border-border px-3 py-2">
            <span className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
              Spend
            </span>
            <input
              type="number"
              min={1}
              step={1}
              value={usd}
              onChange={(e) => setUsd(Number(e.target.value) || 0)}
              className="w-full bg-transparent text-right font-mono text-sm tabular-nums outline-none"
            />
            <span className="font-mono text-[11px] text-muted-foreground">mUSDC</span>
          </label>
        </div>
        <div className="flex flex-col gap-2 font-mono text-xs">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <dt className="text-muted-foreground">Contracts</dt>
            <dd className="text-right tabular-nums">
              {quote ? quote.contracts.toFixed(2) : "—"}
            </dd>
            <dt className="text-muted-foreground">Avg price</dt>
            <dd className="text-right tabular-nums">
              {quote ? cents(quote.avgPrice) : "—"}
            </dd>
            <dt className="text-muted-foreground">Pool fee (2%)</dt>
            <dd className="text-right tabular-nums">{quote ? money(quote.fee) : "—"}</dd>
            <dt className="text-muted-foreground">Min received (1% slippage)</dt>
            <dd className="text-right tabular-nums">
              {quote ? quote.minOut.toFixed(2) : "—"}
            </dd>
            <dt className="text-muted-foreground">Payout if {side.toUpperCase()}</dt>
            <dd className="text-right tabular-nums text-up">
              {quote ? `${money(quote.contracts)} mUSDC` : "—"}
            </dd>
          </dl>
          {closed ? <p className="text-down">Market is closed to new trades.</p> : null}
          {emptyPool ? (
            <div className="space-y-2 text-down">
              <p>
                This market was launched with an empty pool, so swaps cannot fill.
                Seed demo liquidity (paid by the app authority), then sign again.
              </p>
              <button
                type="button"
                onClick={() => void seedPool()}
                disabled={seedBusy}
                className="border border-signal px-3 py-2 uppercase tracking-wide text-signal hover:bg-signal/10 disabled:opacity-50"
              >
                {seedBusy ? "Seeding pool…" : "Seed demo liquidity"}
              </button>
            </div>
          ) : null}
          {lowSol ? (
            <p className="text-down">
              Devnet SOL is too low for fees
              {balances ? ` (${balances.sol.toFixed(4)} SOL)` : ""}. In Phantom:
              Settings → Developer Mode → change network to Devnet, then fund at
              faucet.solana.com. Mainnet SOL will not work.
            </p>
          ) : null}
          {lowUsdc ? <p className="text-down">Not enough mUSDC — use “Get test mUSDC”.</p> : null}
          {canSign ? (
            <button
              type="button"
              onClick={() => void sign()}
              disabled={busy || !quote || closed || emptyPool || lowSol || lowUsdc}
              className="mt-1 border border-signal bg-signal px-4 py-2 uppercase tracking-wide text-ink hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "Waiting for wallet…" : "Sign transaction"}
            </button>
          ) : (
            <p className="text-muted-foreground">Connect a wallet to sign this trade.</p>
          )}
          {result && "sig" in result ? (
            <a
              href={explorerTxUrl(result.sig)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-up hover:underline"
            >
              Confirmed on Solana devnet · view on Solscan ↗
            </a>
          ) : null}
          {result && "error" in result ? <p className="text-down">{result.error}</p> : null}
        </div>
      </div>
    </section>
  );
}

function Positions({
  positions,
  canSign,
  onDone,
}: {
  positions: PortfolioPosition[];
  canSign: boolean;
  onDone: () => Promise<void>;
}) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const [claiming, setClaiming] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ pda: string; text: string; sig?: string } | null>(null);

  async function claim(pda: string) {
    if (!wallet.publicKey || !wallet.signTransaction) return;
    setClaiming(pda);
    setMsg(null);
    try {
      await import("@/lib/solana/buffer-polyfill");
      const [{ AnchorProvider }, { PmAmmClient }, { MUSDC_MINT, PM_AMM_PROGRAM_ID }] =
        await Promise.all([
          import("@anchor-lang/core"),
          import("@pm-amm/sdk"),
          import("@/lib/solana/connection"),
        ]);
      const provider = new AnchorProvider(connection, wallet as never, { commitment: "confirmed" });
      const client = PmAmmClient.fromProvider(provider, PM_AMM_PROGRAM_ID, MUSDC_MINT);
      const sig = await client.send.claimWinnings(new PublicKey(pda));
      setMsg({ pda, text: "Winnings claimed", sig });
      await onDone();
    } catch (e) {
      const text = e instanceof Error ? e.message.slice(0, 180) : "Claim failed";
      setMsg({ pda, text });
    } finally {
      setClaiming(null);
    }
  }

  return (
    <section className="border border-border bg-card/40">
      <h2 className="border-b border-border px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
        PREDICT positions
      </h2>
      {positions.length === 0 ? (
        <p className="px-3 py-6 text-xs text-muted-foreground">
          No positions yet. Open any market, choose PREDICT in the trade card and review a trade.
        </p>
      ) : (
        <ul>
          {positions.map((p) => {
            const won = p.resolved && p.winner === p.side;
            return (
              <li
                key={`${p.pda}:${p.side}`}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0"
              >
                <div className="min-w-0">
                  <Link
                    href={p.href}
                    className="block truncate text-sm font-medium tracking-tight hover:text-signal"
                  >
                    {p.name}
                  </Link>
                  <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                    <span className={p.side === "yes" ? "text-up" : "text-down"}>{p.side}</span> ·{" "}
                    {p.contracts.toFixed(2)} contracts · {cents(p.price)}
                    {p.resolved ? ` · resolved ${p.winner?.toUpperCase() ?? ""}` : ""}
                    {p.caseHref ? (
                      <>
                        {" · "}
                        <Link href={p.caseHref} className="text-signal hover:underline">
                          intelligence
                        </Link>
                      </>
                    ) : null}
                  </p>
                  {msg?.pda === p.pda ? (
                    msg.sig ? (
                      <a
                        href={explorerTxUrl(msg.sig)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-mono text-[10px] text-up hover:underline"
                      >
                        {msg.text} · Solscan ↗
                      </a>
                    ) : (
                      <p className="font-mono text-[10px] text-down">{msg.text}</p>
                    )
                  ) : null}
                </div>
                <div className="text-right">
                  <p className="font-mono text-sm tabular-nums">{money(p.value)}</p>
                  {won && canSign ? (
                    <button
                      type="button"
                      onClick={() => void claim(p.pda)}
                      disabled={claiming === p.pda}
                      className="mt-1 font-mono text-[10px] uppercase tracking-wide text-signal hover:underline disabled:opacity-50"
                    >
                      {claiming === p.pda ? "Claiming…" : "Claim"}
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
