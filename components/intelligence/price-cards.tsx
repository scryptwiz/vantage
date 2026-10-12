"use client";

import { useEffect, useState, type ReactNode } from "react";
import { subscribeClobMarket } from "@/components/intelligence/clob-market";

function cents(price: number | null): string {
  if (price === null || Number.isNaN(price)) return "—";
  return `${Math.round(price * 100)}¢`;
}

function pct(price: number | null): string {
  if (price === null || Number.isNaN(price)) return "";
  return `${Math.round(price * 100)}%`;
}

function looksResolved(yes: number | null, no: number | null): boolean {
  if (yes == null || no == null) return false;
  return (yes >= 0.98 && no <= 0.02) || (no >= 0.98 && yes <= 0.02);
}

export function PriceCards({
  yesPrice,
  noPrice,
  tokenIds,
  href,
  yesLabel = "Yes",
  noLabel = "No",
}: {
  yesPrice: number | null;
  noPrice: number | null;
  tokenIds: string[];
  href: string | null;
  yesLabel?: string;
  noLabel?: string;
}) {
  const [yes, setYes] = useState(yesPrice);
  const [no, setNo] = useState(noPrice);
  const yesId = tokenIds[0] ?? "";
  const noId = tokenIds[1] ?? "";

  useEffect(() => {
    setYes(yesPrice);
    setNo(noPrice);
  }, [yesPrice, noPrice, yesId, noId]);

  useEffect(() => {
    const ids = [yesId, noId].filter(Boolean);
    if (ids.length === 0) return;
    const askSeen = { yes: false, no: false };

    return subscribeClobMarket(ids, (events) => {
      for (const event of events) {
        if (event.type !== "quote") continue;
        const side =
          event.assetId === yesId ? "yes" : event.assetId === noId ? "no" : null;
        if (!side) continue;
        if (event.source === "trade" && askSeen[side]) continue;
        if (event.source === "ask") askSeen[side] = true;
        if (side === "yes") setYes(event.price);
        else setNo(event.price);
        if (!noId && side === "yes") setNo(1 - event.price);
      }
    });
  }, [yesId, noId]);

  const resolved = looksResolved(yes, no);

  function sideCard(
    side: "yes" | "no",
    label: string,
    price: number | null
  ) {
    const isUp = side === "yes";
    return (
      <>
        <p
          className={
            isUp
              ? "font-mono text-[10px] uppercase tracking-wide text-up"
              : "font-mono text-[10px] uppercase tracking-wide text-down"
          }
        >
          {resolved ? label : `Buy ${label}`}
        </p>
        <p
          className={
            isUp
              ? "mt-1 font-mono text-2xl tabular-nums text-up"
              : "mt-1 font-mono text-2xl tabular-nums text-down"
          }
        >
          {cents(price)}
        </p>
        {pct(price) ? (
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
            {pct(price)} implied
          </p>
        ) : null}
        {href && !resolved ? (
          <p
            className={
              isUp
                ? "mt-2 font-mono text-[10px] uppercase tracking-wide text-up/80"
                : "mt-2 font-mono text-[10px] uppercase tracking-wide text-down/80"
            }
          >
            Trade on Polymarket →
          </p>
        ) : null}
      </>
    );
  }

  const shell = (children: ReactNode, side: "yes" | "no") => {
    const className =
      side === "yes"
        ? "border border-up/30 bg-up/5 px-4 py-4 transition-colors hover:bg-up/10"
        : "border border-down/30 bg-down/5 px-4 py-4 transition-colors hover:bg-down/10";
    if (!href || resolved) {
      return <div className={className.replace(" hover:bg-up/10", "").replace(" hover:bg-down/10", "")}>{children}</div>;
    }
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
      >
        {children}
      </a>
    );
  };

  return (
    <div className="mt-6 max-w-lg">
      {resolved ? (
        <p className="mb-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
          Settled · this outcome market is effectively resolved (not the parent
          series odds)
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        {shell(sideCard("yes", yesLabel, yes), "yes")}
        {shell(sideCard("no", noLabel, no), "no")}
      </div>
    </div>
  );
}
