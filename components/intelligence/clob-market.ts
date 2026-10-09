const MARKET_WS = "wss://ws-subscriptions-clob.polymarket.com/ws/market";

export type ClobEvent =
  | { type: "status"; status: "connecting" | "live" | "error" }
  | {
      type: "quote";
      assetId: string;
      price: number;
      source: "ask" | "trade";
    }
  | {
      type: "trade";
      assetId: string;
      price: number;
      size: number;
      side: "BUY" | "SELL";
      timestamp: string;
    };

type Listener = (events: ClobEvent[]) => void;

type Entry = {
  alive: boolean;
  open: boolean;
  listeners: Set<Listener>;
  ws: WebSocket | null;
  ping: ReturnType<typeof setInterval> | null;
  reconnect: ReturnType<typeof setTimeout> | null;
};

const pool = new Map<string, Entry>();

function num(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > 1) return null;
  return n;
}

function lowestAsk(levels: unknown): number | null {
  if (!Array.isArray(levels)) return null;
  let best: number | null = null;
  for (const level of levels) {
    if (!level || typeof level !== "object") continue;
    const price = num((level as { price?: unknown }).price);
    if (price == null) continue;
    if (best == null || price < best) best = price;
  }
  return best;
}

function timestampOf(value: unknown): string {
  const raw = Number(value);
  if (!Number.isFinite(raw)) return new Date().toISOString();
  return new Date(raw < 1e12 ? raw * 1000 : raw).toISOString();
}

export function parseClobEvents(payload: unknown): ClobEvent[] {
  const messages = Array.isArray(payload) ? payload : [payload];
  const events: ClobEvent[] = [];

  for (const message of messages) {
    if (!message || typeof message !== "object") continue;
    const msg = message as Record<string, unknown>;
    const kind = String(msg.event_type ?? msg.type ?? "");
    const assetId = typeof msg.asset_id === "string" ? msg.asset_id : "";

    if (kind === "best_bid_ask" && assetId) {
      const ask = num(msg.best_ask);
      if (ask != null) events.push({ type: "quote", assetId, price: ask, source: "ask" });
    }

    if (kind === "book" && assetId) {
      const ask = lowestAsk(msg.asks);
      if (ask != null) events.push({ type: "quote", assetId, price: ask, source: "ask" });
    }

    if (kind === "price_change") {
      const changes = Array.isArray(msg.price_changes) ? msg.price_changes : [msg];
      for (const change of changes) {
        if (!change || typeof change !== "object") continue;
        const row = change as Record<string, unknown>;
        const id = typeof row.asset_id === "string" ? row.asset_id : assetId;
        const ask = num(row.best_ask);
        if (!id || ask == null) continue;
        events.push({ type: "quote", assetId: id, price: ask, source: "ask" });
      }
    }

    if (kind === "last_trade_price" && assetId) {
      const price = num(msg.price);
      const size = Number(msg.size);
      const side = String(msg.side ?? "").toUpperCase();
      if (price == null || !Number.isFinite(size)) continue;
      if (side !== "BUY" && side !== "SELL") continue;
      events.push({ type: "quote", assetId, price, source: "trade" });
      events.push({
        type: "trade",
        assetId,
        price,
        size,
        side,
        timestamp: timestampOf(msg.timestamp),
      });
    }
  }

  return events;
}

function fanout(entry: Entry, events: ClobEvent[]) {
  if (events.length === 0) return;
  for (const listener of entry.listeners) listener(events);
}

function connect(entry: Entry, tokenIds: string[]) {
  if (!entry.alive) return;
  entry.open = false;
  fanout(entry, [{ type: "status", status: "connecting" }]);

  const ws = new WebSocket(MARKET_WS);
  entry.ws = ws;

  ws.onopen = () => {
    if (!entry.alive || entry.ws !== ws) return;
    ws.send(
      JSON.stringify({
        assets_ids: tokenIds,
        type: "market",
        custom_feature_enabled: true,
      })
    );
    entry.open = true;
    fanout(entry, [{ type: "status", status: "live" }]);
    entry.ping = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) ws.send("PING");
    }, 10_000);
  };

  ws.onmessage = (evt) => {
    if (!entry.alive || entry.ws !== ws) return;
    const raw = String(evt.data ?? "");
    if (!raw || raw === "PONG") return;
    try {
      fanout(entry, parseClobEvents(JSON.parse(raw) as unknown));
    } catch {
      return;
    }
  };

  ws.onerror = () => {
    if (!entry.alive || entry.ws !== ws) return;
    fanout(entry, [{ type: "status", status: "error" }]);
  };

  ws.onclose = () => {
    if (entry.ping) clearInterval(entry.ping);
    entry.ping = null;
    entry.open = false;
    if (!entry.alive || entry.ws !== ws) return;
    entry.reconnect = setTimeout(() => connect(entry, tokenIds), 2000);
  };
}

function teardown(entry: Entry) {
  entry.alive = false;
  entry.open = false;
  if (entry.ping) clearInterval(entry.ping);
  if (entry.reconnect) clearTimeout(entry.reconnect);
  entry.ws?.close();
  entry.ws = null;
}

/** One Polymarket market socket per token set, shared by the price cards and the trade list. */
export function subscribeClobMarket(tokenIds: string[], listener: Listener): () => void {
  const key = tokenIds.join("|");
  let entry = pool.get(key);
  if (!entry) {
    entry = {
      alive: true,
      open: false,
      listeners: new Set(),
      ws: null,
      ping: null,
      reconnect: null,
    };
    pool.set(key, entry);
    connect(entry, tokenIds);
  }
  entry.listeners.add(listener);
  if (entry.open) listener([{ type: "status", status: "live" }]);

  return () => {
    const current = pool.get(key);
    if (!current) return;
    current.listeners.delete(listener);
    if (current.listeners.size === 0) {
      teardown(current);
      pool.delete(key);
    }
  };
}
