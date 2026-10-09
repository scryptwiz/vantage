import { fetchPolymarketMarketByConditionId } from "@/lib/adapters/polymarket";
import { sql } from "@/lib/db";
import { embedTexts, toVectorLiteral } from "@/lib/gemini";
import { scoreNewsImpact } from "@/lib/impact-scorer";

export const runtime = "nodejs";
export const maxDuration = 120;

const SIMILARITY_FLOOR = 0.32;
const TOP_K = 4;
const IMPACT_PACE_MS = 1200;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type NewsHit = {
  id: string;
  headline: string;
  summary: string;
  similarity: number;
  news_url: string | null;
  news_platform: string;
};

/**
 * On-demand intelligence for a Polymarket condition id.
 * Market is fetched live from Gamma.
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: conditionId } = await context.params;
    const market = await fetchPolymarketMarketByConditionId(
      decodeURIComponent(conditionId)
    );
    if (!market) {
      return Response.json(
        { ok: false, error: "Market not found on Polymarket" },
        { status: 404 }
      );
    }

    const marketText = `${market.headline}\n${market.body_text ?? market.summary}`;
    const [embedding] = await embedTexts([marketText]);
    if (!embedding?.length) {
      return Response.json(
        { ok: false, error: "Failed to embed market for news search" },
        { status: 502 }
      );
    }

    const lit = toVectorLiteral(embedding);
    const db = sql();
    const hits = (await db`
      SELECT
        n.id::text AS id,
        n.headline,
        n.summary,
        n.source_platform AS news_platform,
        n.news_meta->>'url' AS news_url,
        (1 - (n.embedding <=> ${lit}::vector))::float AS similarity
      FROM unified_events n
      WHERE n.source_type = 'news'
        AND n.embedding IS NOT NULL
      ORDER BY n.embedding <=> ${lit}::vector
      LIMIT ${TOP_K}
    `) as NewsHit[];

    const candidates = hits.filter((h) => h.similarity >= SIMILARITY_FLOOR);
    if (candidates.length === 0) {
      return Response.json({
        ok: true,
        scored: 0,
        linked: 0,
        impacts: [],
        message:
          hits.length === 0
            ? "No news available yet."
            : "No related news found for this market.",
      });
    }

    let scored = 0;
    const impacts: Array<{
      direction: string;
      confidence: number;
      reason: string;
      trade_hint: string | null;
      similarity: number;
      news_id: string;
      news_headline: string;
      news_url: string | null;
      news_platform: string;
    }> = [];

    for (let i = 0; i < candidates.length; i++) {
      const news = candidates[i]!;
      if (i > 0) await sleep(IMPACT_PACE_MS);
      const impact = await scoreNewsImpact({
        marketHeadline: market.headline,
        marketRules: market.body_text ?? market.summary,
        newsHeadline: news.headline,
        newsSummary: news.summary,
      });
      scored += 1;
      if (!impact.relevant) continue;

      impacts.push({
        direction: impact.direction,
        confidence: impact.confidence,
        reason: impact.reason,
        trade_hint: impact.trade_hint || null,
        similarity: news.similarity,
        news_id: news.id,
        news_headline: news.headline,
        news_url: news.news_url,
        news_platform: news.news_platform,
      });
    }

    return Response.json({
      ok: true,
      scored,
      linked: impacts.length,
      impacts,
      message: `Scored ${scored} headlines · linked ${impacts.length}`,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Analyze failed";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
