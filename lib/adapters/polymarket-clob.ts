const CLOB = "https://clob.polymarket.com";

export type PricePoint = { t: number; p: number };

/** YES price history for a CLOB token (hourly points over the last week). */
export async function fetchPriceHistory(
  tokenId: string,
  interval: "1d" | "1w" | "1m" = "1w"
): Promise<PricePoint[]> {
  if (!tokenId) return [];
  try {
    const res = await fetch(
      `${CLOB}/prices-history?market=${encodeURIComponent(tokenId)}&interval=${interval}&fidelity=60`,
      { next: { revalidate: 300 }, signal: AbortSignal.timeout(6_000) }
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { history?: PricePoint[] };
    return (data.history ?? []).filter(
      (pt) => Number.isFinite(pt.t) && Number.isFinite(pt.p)
    );
  } catch {
    return [];
  }
}

/** Ask levels for buying a token: [price, size], cheapest first. */
export async function fetchClobAsks(
  tokenId: string
): Promise<Array<[number, number]>> {
  if (!tokenId) return [];
  try {
    const res = await fetch(`${CLOB}/book?token_id=${encodeURIComponent(tokenId)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      asks?: Array<{ price: string; size: string }>;
    };
    return (data.asks ?? [])
      .map((a) => [Number(a.price), Number(a.size)] as [number, number])
      .filter(([p, s]) => p > 0 && p < 1 && s > 0)
      .sort((a, b) => a[0] - b[0]);
  } catch {
    return [];
  }
}
