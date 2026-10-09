"use client";

import { useEffect, useState } from "react";
import { subscribeClobMarket } from "@/components/intelligence/clob-market";

function cents(price: number | null): string {
  if (price === null || Number.isNaN(price)) return "—";
  return `${Math.round(price * 100)}¢`;
}

export function PriceCards({
  yesPrice,
  noPrice,
  tokenIds,
  href,
}: {
  yesPrice: number | null;
  noPrice: number | null;
  tokenIds: string[];
  href: string | null;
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

  const yesCard = (
    <>
      <p className="font-mono text-[10px] uppercase tracking-wide text-up">Buy Yes</p>
      <p className="mt-1 font-mono text-2xl tabular-nums text-up">{cents(yes)}</p>
      {href ? (
        <p className="mt-2 font-mono text-[10px] uppercase tracking-wide text-up/80">
          Trade on Polymarket →
        </p>
      ) : null}
    </>
  );
  const noCard = (
    <>
      <p className="font-mono text-[10px] uppercase tracking-wide text-down">Buy No</p>
      <p className="mt-1 font-mono text-2xl tabular-nums text-down">{cents(no)}</p>
      {href ? (
        <p className="mt-2 font-mono text-[10px] uppercase tracking-wide text-down/80">
          Trade on Polymarket →
        </p>
      ) : null}
    </>
  );

  if (!href) {
    return (
      <div className="mt-6 grid max-w-lg grid-cols-2 gap-3">
        <div className="border border-up/30 bg-up/5 px-4 py-4">{yesCard}</div>
        <div className="border border-down/30 bg-down/5 px-4 py-4">{noCard}</div>
      </div>
    );
  }

  return (
    <div className="mt-6 grid max-w-lg grid-cols-2 gap-3">
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="border border-up/30 bg-up/5 px-4 py-4 transition-colors hover:bg-up/10"
      >
        {yesCard}
      </a>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="border border-down/30 bg-down/5 px-4 py-4 transition-colors hover:bg-down/10"
      >
        {noCard}
      </a>
    </div>
  );
}
