"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { VENUE_NAMES, VenueLogo } from "@/components/venues/venue-logo";
import { cn } from "@/lib/utils";

type VenueKey = "polymarket" | "jupiter" | "predict";

type QuoteResponse = {
  ok?: boolean;
  avgPrice?: number | null;
  contracts?: number | null;
  fee?: number | null;
  note?: string | null;
  error?: string;
};

export type TradePreviewProps = {
  yesLabel: string;
  noLabel: string;
  polymarket: {
    yesPrice: number | null;
    noPrice: number | null;
    yesToken: string | null;
    noToken: string | null;
    url: string | null;
  };
  jupiter: {
    marketId: string;
    url: string;
    buyYes: number | null;
    buyNo: number | null;
  } | null;
  predict: { pda: string; price: number; url: string } | null;
  /** Polymarket conditionId that can be mirrored onto pm-AMM devnet. */
  launch: { conditionId: string; eventSlug: string | null } | null;
};

function cents(p: number | null | undefined) {
  if (p == null || !Number.isFinite(p)) return "—";
  return `${(p * 100).toFixed(1)}¢`;
}

export function TradePreview(props: TradePreviewProps) {
  const router = useRouter();
  const venues = useMemo(() => {
    const v: VenueKey[] = [];
    if (props.predict) v.push("predict");
    if (props.jupiter) v.push("jupiter");
    if (props.polymarket.yesToken || props.polymarket.url) v.push("polymarket");
    if (v.length === 0) v.push("polymarket");
    return v;
  }, [props.predict, props.jupiter, props.polymarket.yesToken, props.polymarket.url]);

  const [venue, setVenue] = useState<VenueKey>(venues[0]!);
  const [side, setSide] = useState<"yes" | "no">("yes");
  const [usd, setUsd] = useState(100);
  const [quote, setQuote] = useState<QuoteResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [launchMsg, setLaunchMsg] = useState<string | null>(null);

  const prices =
    venue === "predict" && props.predict
      ? { yes: props.predict.price, no: 1 - props.predict.price }
      : venue === "jupiter" && props.jupiter
        ? { yes: props.jupiter.buyYes, no: props.jupiter.buyNo }
        : { yes: props.polymarket.yesPrice, no: props.polymarket.noPrice };

  useEffect(() => {
    const qs = new URLSearchParams({ venue, side, usd: String(usd) });
    if (venue === "polymarket") {
      const token = side === "yes" ? props.polymarket.yesToken : props.polymarket.noToken;
      if (!token) return;
      qs.set("token", token);
    } else if (venue === "jupiter" && props.jupiter) {
      qs.set("market", props.jupiter.marketId);
    } else if (venue === "predict" && props.predict) {
      qs.set("pda", props.predict.pda);
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/quote?${qs}`, { signal: ctrl.signal });
        setQuote((await res.json()) as QuoteResponse);
      } catch {
        /* aborted */
      } finally {
        setLoading(false);
      }
    }, 350);
    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [venue, side, usd, props.polymarket.yesToken, props.polymarket.noToken, props.jupiter, props.predict]);

  async function launch() {
    if (!props.launch) return;
    setLaunching(true);
    setLaunchMsg(null);
    try {
      const res = await fetch("/api/solana/mirror", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(props.launch),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setLaunchMsg(data.error ?? "Launch failed");
        return;
      }
      setLaunchMsg("Live on Solana devnet");
      router.refresh();
    } catch {
      setLaunchMsg("Launch failed");
    } finally {
      setLaunching(false);
    }
  }

  const reviewHref =
    props.predict &&
    `/portfolio?pda=${encodeURIComponent(props.predict.pda)}&side=${side}&usd=${usd}`;

  return (
    <section className="border border-border bg-card/40">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <h3 className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
          Trade preview
        </h3>
        <div className="flex gap-1">
          {venues.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setVenue(v)}
              className={cn(
                "flex items-center gap-1.5 border px-1.5 py-1 font-mono text-[10px] uppercase tracking-wide transition-colors",
                v === venue
                  ? "border-signal/60 text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <VenueLogo venue={v} className="size-4 text-[7px]" />
              {VENUE_NAMES[v]}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 px-3 pt-3">
        {(["yes", "no"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSide(s)}
            className={cn(
              "border px-3 py-2 text-left transition-colors",
              side === s
                ? s === "yes"
                  ? "border-up/60 bg-up/10"
                  : "border-down/60 bg-down/10"
                : "border-border hover:bg-muted/40"
            )}
          >
            <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
              {s === "yes" ? props.yesLabel : props.noLabel}
            </p>
            <p
              className={cn(
                "font-mono text-lg tabular-nums",
                s === "yes" ? "text-up" : "text-down"
              )}
            >
              {cents(s === "yes" ? prices.yes : prices.no)}
            </p>
          </button>
        ))}
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 px-3 py-3 font-mono text-xs">
        <dt className="text-muted-foreground">Order size</dt>
        <dd className="flex items-center justify-end gap-1">
          <span className="text-muted-foreground">$</span>
          <input
            type="number"
            min={1}
            step={10}
            value={usd}
            onChange={(e) => setUsd(Math.max(1, Number(e.target.value) || 1))}
            className="w-20 border border-border bg-background px-1.5 py-0.5 text-right tabular-nums"
            aria-label="Order size in USD"
          />
        </dd>
        <dt className="text-muted-foreground">Est. fill</dt>
        <dd className="text-right tabular-nums">
          {loading ? "…" : cents(quote?.avgPrice)}
        </dd>
        <dt className="text-muted-foreground">Contracts</dt>
        <dd className="text-right tabular-nums">
          {loading || quote?.contracts == null ? "—" : quote.contracts.toFixed(1)}
        </dd>
        {quote?.note || quote?.error ? (
          <dd className="col-span-2 text-right text-[10px] text-muted-foreground">
            {quote.error ?? quote.note}
          </dd>
        ) : null}
      </dl>

      <div className="flex flex-wrap items-center gap-2 border-t border-border px-3 py-3">
        {venue === "predict" && reviewHref ? (
          <Link
            href={reviewHref}
            className="bg-signal px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-signal-foreground hover:opacity-90"
          >
            Review trade →
          </Link>
        ) : null}
        {venue === "jupiter" && props.jupiter ? (
          <a
            href={props.jupiter.url}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-signal px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-signal-foreground hover:opacity-90"
          >
            Open on Jupiter ↗
          </a>
        ) : null}
        {venue === "polymarket" && props.polymarket.url ? (
          <a
            href={props.polymarket.url}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-signal px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-signal-foreground hover:opacity-90"
          >
            Open on Polymarket ↗
          </a>
        ) : null}
        {!props.predict && props.launch ? (
          <button
            type="button"
            onClick={launch}
            disabled={launching}
            className="border border-signal/60 px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-signal transition-colors hover:bg-signal/10 disabled:opacity-50"
          >
            {launching ? "Launching…" : "Launch on Solana"}
          </button>
        ) : null}
        {launchMsg ? (
          <p className="font-mono text-[10px] text-muted-foreground">{launchMsg}</p>
        ) : null}
      </div>
    </section>
  );
}
