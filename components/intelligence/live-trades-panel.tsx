"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { subscribeClobMarket } from "@/components/intelligence/clob-market";
import { cn } from "@/lib/utils";

type LiveRow = {
  id: string;
  side: "BUY" | "SELL";
  outcome: string | null;
  price: number;
  size: number;
  traded_at: string;
  flash: boolean;
};

type ConnStatus = "connecting" | "live" | "error";

export function LiveTradesPanel({ tokenIds }: { tokenIds: string[] }) {
  const tokenKey = useMemo(() => tokenIds.join("|"), [tokenIds]);
  const hasTokens = tokenIds.length > 0;

  const [rows, setRows] = useState<LiveRow[]>([]);
  const [conn, setConn] = useState<ConnStatus>("connecting");
  const seen = useRef(new Set<string>());

  useEffect(() => {
    if (!hasTokens) return;

    let flushTimer: ReturnType<typeof setTimeout> | null = null;
    const queue: LiveRow[] = [];
    seen.current = new Set();

    function enqueue(row: LiveRow) {
      queue.push(row);
      if (flushTimer != null) return;
      flushTimer = setTimeout(() => {
        const batch = queue.splice(0, queue.length).map((r) => ({
          ...r,
          flash: true,
        }));
        flushTimer = null;
        if (batch.length === 0) return;
        setRows((prev) => [...batch].reverse().concat(prev).slice(0, 40));
      }, 200);
    }

    const unsubscribe = subscribeClobMarket(tokenIds, (events) => {
      for (const event of events) {
        if (event.type === "status") {
          setConn(event.status);
          continue;
        }
        if (event.type !== "trade") continue;
        const id = `ws-${event.assetId}-${event.timestamp}-${event.price}-${event.size}`;
        if (seen.current.has(id)) continue;
        seen.current.add(id);
        enqueue({
          id,
          side: event.side,
          outcome: null,
          price: event.price,
          size: event.size,
          traded_at: event.timestamp,
          flash: false,
        });
      }
    });

    return () => {
      if (flushTimer != null) clearTimeout(flushTimer);
      unsubscribe();
    };
  }, [hasTokens, tokenKey, tokenIds]);

  const status: ConnStatus | "idle" = hasTokens ? conn : "idle";
  const listHeight = rows.length === 0 ? "h-28" : "h-56 lg:h-72";

  return (
    <section className="flex min-h-0 flex-1 flex-col border-b border-border px-4 py-4 md:px-5 lg:border-b-0">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
          Live trades ({rows.length})
        </h2>
        <p
          className={cn(
            "font-mono text-[10px] uppercase tracking-wide",
            status === "live"
              ? "text-up"
              : status === "error"
                ? "text-down"
                : "text-muted-foreground"
          )}
        >
          {status === "live"
            ? "Live"
            : status === "connecting"
              ? "Connecting…"
              : status === "error"
                ? "Reconnecting"
                : "Idle"}
        </p>
      </div>

      <div className={cn("mt-3 overflow-y-auto border border-border bg-card/40", listHeight)}>
        {rows.length === 0 ? (
          <p className="px-3 py-4 font-mono text-xs text-muted-foreground">
            Waiting for tape…
          </p>
        ) : (
          <ul className="font-mono text-xs">
            <li className="sticky top-0 grid grid-cols-[56px_1fr_1fr_minmax(0,7rem)] gap-2 border-b border-border bg-card px-3 py-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">
              <span>Side</span>
              <span className="text-right">Price</span>
              <span className="text-right">Size</span>
              <span className="text-right">Time</span>
            </li>
            {rows.map((t) => (
              <li
                key={t.id}
                className={cn(
                  "grid grid-cols-[56px_1fr_1fr_minmax(0,7rem)] gap-2 border-b border-border/60 px-3 py-1.5",
                  t.flash && "trade-flash"
                )}
              >
                <span className={t.side === "BUY" ? "text-up" : "text-down"}>
                  {t.side}
                </span>
                <span className="text-right tabular-nums text-signal">
                  {Math.round(t.price * 100)}¢
                </span>
                <span className="text-right tabular-nums text-muted-foreground">
                  {t.size}
                </span>
                <span className="truncate text-right text-muted-foreground">
                  {new Date(t.traded_at).toLocaleTimeString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
