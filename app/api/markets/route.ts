import {
  MARKET_CATEGORIES,
  type MarketCategory,
} from "@/lib/classify-category";
import { loadMarketsPageLive } from "@/lib/markets-feed";

export const runtime = "nodejs";
export const maxDuration = 60;

function parseCategory(raw: string | null): MarketCategory | "all" {
  if (raw && (MARKET_CATEGORIES as string[]).includes(raw)) {
    return raw as MarketCategory;
  }
  return "all";
}

// Polymarket Gamma only
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const offset = Number(url.searchParams.get("offset") ?? "0");
    const limit = Number(url.searchParams.get("limit") ?? "12");
    const category = parseCategory(url.searchParams.get("category"));

    const page = await loadMarketsPageLive({
      offset: Number.isFinite(offset) ? offset : 0,
      limit: Number.isFinite(limit) ? limit : 12,
      category,
    });

    return Response.json(
      {
        ok: true,
        groups: page.groups,
        markets: page.markets,
        nextOffset: page.nextOffset,
        hasMore: page.hasMore,
        fetched: page.fetched,
        source: "polymarket_live",
        stored: false,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
        },
      }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load markets";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
