import { searchPolymarketMarkets } from "@/lib/adapters/polymarket";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Live Polymarket search — open markets only. */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim();
    const limit = Math.min(
      Number(url.searchParams.get("limit") ?? "8") || 8,
      12
    );

    if (q.length < 2) {
      return Response.json({ ok: true, q, results: [] });
    }

    const results = await searchPolymarketMarkets(q, limit);
    return Response.json(
      { ok: true, q, results },
      {
        headers: {
          "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30",
        },
      }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Search failed";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
