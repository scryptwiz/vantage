import { searchPolymarketMarkets } from "@/lib/adapters/polymarket";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Global Polymarket public-search with pagination — open markets as board groups. */
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim();
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
    const limitPerType = Math.min(
      Number(url.searchParams.get("limit") ?? "20") || 20,
      50
    );

    if (q.length < 1) {
      return Response.json({
        ok: true,
        q,
        page,
        results: [],
        groups: [],
        hasMore: false,
        totalResults: 0,
      });
    }

    const data = await searchPolymarketMarkets(q, { page, limitPerType });
    return Response.json(
      {
        ok: true,
        q,
        page: data.page,
        results: data.results,
        groups: data.groups,
        hasMore: data.hasMore,
        totalResults: data.totalResults,
      },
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
