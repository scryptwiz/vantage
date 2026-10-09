/**
 * Later: upgrade hot path to CLOB market WS `last_trade_price`.
 */

const TRADES_URL = "https://data-api.polymarket.com/trades";

export type PolymarketTrade = {
  condition_id: string;
  asset_id: string;
  side: "BUY" | "SELL";
  outcome: string | null;
  price: number;
  size: number;
  traded_at: string;
  transaction_hash: string;
  title: string | null;
  slug: string | null;
  trader_name: string | null;
  raw: Record<string, unknown>;
};

type DataApiTrade = {
  proxyWallet?: string;
  side?: string;
  asset?: string;
  conditionId?: string;
  size?: number;
  price?: number;
  timestamp?: number;
  title?: string;
  slug?: string;
  outcome?: string;
  name?: string;
  pseudonym?: string;
  transactionHash?: string;
};

function normalise(raw: DataApiTrade): PolymarketTrade | null {
  const conditionId = raw.conditionId?.trim();
  const assetId = raw.asset?.trim();
  const tx = raw.transactionHash?.trim();
  const sideRaw = raw.side?.toUpperCase();
  const price = Number(raw.price);
  const size = Number(raw.size);
  const ts = Number(raw.timestamp);

  if (!conditionId || !assetId || !tx) return null;
  if (sideRaw !== "BUY" && sideRaw !== "SELL") return null;
  if (!Number.isFinite(price) || !Number.isFinite(size) || !Number.isFinite(ts)) {
    return null;
  }

  const tradedAt = new Date(ts * 1000);
  if (Number.isNaN(tradedAt.getTime())) return null;

  return {
    condition_id: conditionId,
    asset_id: assetId,
    side: sideRaw,
    outcome: raw.outcome?.trim() || null,
    price,
    size,
    traded_at: tradedAt.toISOString(),
    transaction_hash: tx,
    title: raw.title?.trim() || null,
    slug: raw.slug?.trim() || null,
    trader_name: raw.name?.trim() || raw.pseudonym?.trim() || null,
    raw: raw as Record<string, unknown>,
  };
}

export async function fetchPolymarketTrades(options?: {
  limit?: number;
  offset?: number;
  conditionId?: string;
}): Promise<PolymarketTrade[]> {
  const limit = Math.min(Math.max(options?.limit ?? 100, 1), 500);
  const offset = Math.max(options?.offset ?? 0, 0);
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });
  if (options?.conditionId) {
    params.set("market", options.conditionId);
  }

  const res = await fetch(`${TRADES_URL}?${params}`, {
    headers: { Accept: "application/json" },
    next: { revalidate: 0 },
  });
  if (!res.ok) {
    throw new Error(`Polymarket Data API trades error ${res.status}`);
  }

  const data = (await res.json()) as unknown;
  if (!Array.isArray(data)) {
    throw new Error("Polymarket trades returned non-array body");
  }

  return data
    .map((row) => normalise(row as DataApiTrade))
    .filter((t): t is PolymarketTrade => t !== null);
}
