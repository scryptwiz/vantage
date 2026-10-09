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
        const batch = queue.splice(0, queue.length);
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
        });
      }
    });

    return () => {
      if (flushTimer != null) clearTimeout(flushTimer);
      unsubscribe();
    };
  }, [hasTokens, tokenKey, tokenIds]);

  const status: ConnStatus | "idle" = hasTokens ? conn : "idle";

  return (
    <section className="border-b border-border px-4 py-6 md:px-6">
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

      <div className="mt-4 h-72 overflow-y-auto border-t border-border">
        {rows.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">Waiting for trades…</p>
        ) : (
          <ul className="divide-y divide-border font-mono text-xs">
            {rows.map((t) => (
              <li
                key={t.id}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5"
              >
                <span className={t.side === "BUY" ? "text-up" : "text-down"}>
                  {t.side}
                  {t.outcome ? ` ${t.outcome}` : ""}
                </span>
                <span className="tabular-nums text-signal">
                  {Math.round(t.price * 100)}¢ · size {t.size}
                </span>
                <span className="w-full text-muted-foreground md:w-auto">
                  {new Date(t.traded_at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
