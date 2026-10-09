"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const MARKET_WS = "wss://ws-subscriptions-clob.polymarket.com/ws/market";

type LiveRow = {
  id: string;
  side: "BUY" | "SELL";
  outcome: string | null;
  price: number;
  size: number;
  traded_at: string;
};

type WsTradeMsg = {
  event_type?: string;
  type?: string;
  asset_id?: string;
  price?: string | number;
  size?: string | number;
  side?: string;
  timestamp?: string | number;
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

    let closed = false;
    let started = false;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let flushTimer: ReturnType<typeof setTimeout> | null = null;
    const queue: LiveRow[] = [];
    let ws: WebSocket | null = null;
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

    function connect() {
      if (closed) return;
      ws = new WebSocket(MARKET_WS);

      ws.onopen = () => {
        if (closed || !ws) return;
        ws.send(
          JSON.stringify({
            assets_ids: tokenIds,
            type: "market",
            custom_feature_enabled: true,
          })
        );
        setConn("live");
        pingTimer = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) ws.send("PING");
        }, 10_000);
      };

      ws.onmessage = (evt) => {
        const raw = String(evt.data ?? "");
        if (!raw || raw === "PONG") return;

        let msgs: WsTradeMsg[] = [];
        try {
          const parsed = JSON.parse(raw) as unknown;
          msgs = Array.isArray(parsed)
            ? (parsed as WsTradeMsg[])
            : [parsed as WsTradeMsg];
        } catch {
          return;
        }

        for (const msg of msgs) {
          const kind = msg.event_type ?? msg.type;
          if (kind !== "last_trade_price") continue;

          const price = Number(msg.price);
          const size = Number(msg.size);
          const sideRaw = String(msg.side ?? "").toUpperCase();
          if (!Number.isFinite(price) || !Number.isFinite(size)) continue;
          if (sideRaw !== "BUY" && sideRaw !== "SELL") continue;

          const rawTs = Number(msg.timestamp);
          const ts = Number.isFinite(rawTs)
            ? new Date(rawTs < 1e12 ? rawTs * 1000 : rawTs).toISOString()
            : new Date().toISOString();
          const id = `ws-${msg.asset_id ?? "x"}-${msg.timestamp ?? Date.now()}-${price}-${size}`;
          if (seen.current.has(id)) continue;
          seen.current.add(id);

          enqueue({
            id,
            side: sideRaw as "BUY" | "SELL",
            outcome: null,
            price,
            size,
            traded_at: ts,
          });
        }
      };

      ws.onerror = () => {
        if (!closed) setConn("error");
      };

      ws.onclose = () => {
        if (pingTimer) clearInterval(pingTimer);
        pingTimer = null;
        if (!closed) {
          setConn("connecting");
          reconnectTimer = setTimeout(connect, 2000);
        }
      };
    }

    const start = () => {
      if (closed || started) return;
      started = true;
      connect();
    };
    const idleId = window.requestIdleCallback?.(start, { timeout: 1200 });
    const timeoutId = idleId == null ? window.setTimeout(start, 250) : null;

    return () => {
      closed = true;
      if (idleId != null) window.cancelIdleCallback(idleId);
      if (timeoutId != null) window.clearTimeout(timeoutId);
      if (flushTimer != null) clearTimeout(flushTimer);
      if (pingTimer) clearInterval(pingTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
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
