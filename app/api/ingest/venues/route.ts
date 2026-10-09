import { fetchPolymarketEventPage } from "@/lib/adapters/polymarket";
import { assertCronAuthorized } from "@/lib/cron-auth";

export const runtime = "nodejs";

/**
 * Smoke-check Polymarket Gamma only.
 */
export async function POST(request: Request) {
  const unauthorized = assertCronAuthorized(request);
  if (unauthorized) return unauthorized;

  try {
    const url = new URL(request.url);
    const limit = Number(url.searchParams.get("limit") ?? "10");
    const offset = Number(url.searchParams.get("offset") ?? "0");
    const bundles = await fetchPolymarketEventPage(
      Number.isFinite(limit) ? limit : 10,
      Number.isFinite(offset) ? offset : 0
    );
    const markets = bundles.flatMap((b) => b.markets);
    return Response.json({
      ok: true,
      source: "polymarket_events",
      stored: false,
      note: "Markets are not persisted — UI reads Polymarket live.",
      parent_events: bundles.length,
      fetched: markets.length,
      offset: Number.isFinite(offset) ? offset : 0,
      inserted: 0,
      updated: 0,
      ingested: 0,
      skipped: 0,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ingest failed";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
