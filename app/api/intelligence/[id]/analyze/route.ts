import { searchGoogleNewsQueries } from "@/lib/adapters/google-news";
import { fetchPolymarketMarketByConditionId } from "@/lib/adapters/polymarket";
import {
  fetchWikipediaByEntities,
  fetchWikipediaContext,
} from "@/lib/adapters/wikipedia";
import { sql } from "@/lib/db";
import { sanitizeNewsQueries } from "@/lib/evidence-plan-prompt";
import { planMarketEvidence } from "@/lib/evidence-planner";
import { embedTexts, toVectorLiteral } from "@/lib/gemini";
import { scoreNewsImpacts } from "@/lib/impact-scorer";
import { buildEvidence, commitVerdict } from "@/lib/ledger-records";
import { resolveOutcomeLabels } from "@/lib/outcome-labels";
import { scoreMarketVerdict } from "@/lib/verdict-scorer";

export const runtime = "nodejs";
/** Vercel Pro/Fluid: keep under gateway; Hobby is ~10s and will still 504. */
export const maxDuration = 60;

const SIMILARITY_FLOOR = 0.28;
const TOP_K_PER_QUERY = 3;
const MAX_CANDIDATES = 4;

type NewsHit = {
  id: string;
  headline: string;
  summary: string;
  similarity: number;
  news_url: string | null;
  news_platform: string;
  published_at?: string | null;
};

async function searchNeonByQuery(
  query: string,
  cutoffIso: string,
  limit: number
): Promise<NewsHit[]> {
  let embedding: number[] | undefined;
  try {
    [embedding] = await embedTexts([query]);
  } catch {
    return [];
  }
  if (!embedding?.length) return [];
  const lit = toVectorLiteral(embedding);
  const db = sql();
  try {
    return (await db`
      SELECT
        n.id::text AS id,
        n.headline,
        n.summary,
        n.source_platform AS news_platform,
        n.news_meta->>'url' AS news_url,
        n.published_at::text AS published_at,
        (1 - (n.embedding <=> ${lit}::vector))::float AS similarity
      FROM unified_events n
      WHERE n.source_type = 'news'
        AND n.embedding IS NOT NULL
        AND n.published_at >= ${cutoffIso}::timestamptz
      ORDER BY n.embedding <=> ${lit}::vector
      LIMIT ${limit}
    `) as NewsHit[];
  } catch {
    return [];
  }
}

/**
 * On-demand intelligence: AI plans searches → retrieve → score → verdict.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: conditionId } = await context.params;
    const url = new URL(request.url);
    const eventSlug = url.searchParams.get("event");

    const market = await fetchPolymarketMarketByConditionId(
      decodeURIComponent(conditionId),
      { eventSlug }
    );
    if (!market) {
      return Response.json(
        { ok: false, error: "Market not found on Polymarket" },
        { status: 404 }
      );
    }

    const meta = market.market_meta;
    const marketHeadline = market.headline;
    const marketRules = market.body_text ?? market.summary;
    const marketCategory = market.sector?.[0] ?? null;
    const asOf = new Date();
    const asOfDate = asOf.toISOString().slice(0, 10);

    const plan = await planMarketEvidence({
      marketHeadline,
      eventTitle: meta?.event_title ?? null,
      groupItemTitle: meta?.group_item_title ?? null,
      marketRules,
      category: marketCategory,
      asOfDate,
      resolutionDate: meta?.resolution_date ?? null,
    });

    const rawQueries =
      plan.news_queries.length > 0
        ? plan.news_queries
        : [
            [meta?.event_title, marketHeadline].filter(Boolean).join(" "),
          ].filter((q) => q.trim().length >= 3);
    const queries = sanitizeNewsQueries(rawQueries, asOf);

    const cutoffMs = asOf.getTime() - plan.recency_days * 24 * 60 * 60 * 1000;
    const cutoff = new Date(cutoffMs).toISOString();

    const wikiPromise =
      plan.wiki_entities.length > 0
        ? fetchWikipediaByEntities(plan.wiki_entities, {
            avoid: plan.avoid,
            limit: 2,
          })
        : fetchWikipediaContext({
            headline: marketHeadline,
            eventTitle: meta?.event_title ?? null,
            groupItemTitle: meta?.group_item_title ?? null,
            description: marketRules,
          });

    const liveNewsPromise = searchGoogleNewsQueries(queries, {
      perQuery: 3,
      maxTotal: MAX_CANDIDATES,
      whenDays: plan.recency_days,
    });

    // Live Google News and Neon search overlap. Scoring is one batched call.
    const [liveNews, neonBatches] = await Promise.all([
      liveNewsPromise,
      Promise.all(
        queries
          .slice(0, 2)
          .map((q) => searchNeonByQuery(q, cutoff, TOP_K_PER_QUERY))
      ),
    ]);
    const neonHits: NewsHit[] = [];
    const seenNeon = new Set<string>();
    for (const batch of neonBatches) {
      for (const hit of batch) {
        if (hit.similarity < SIMILARITY_FLOOR) continue;
        if (seenNeon.has(hit.id)) continue;
        seenNeon.add(hit.id);
        neonHits.push(hit);
      }
    }

    const candidateMap = new Map<string, NewsHit>();
    for (const item of liveNews) {
      if (item.published_at) {
        const t = Date.parse(item.published_at);
        if (Number.isFinite(t) && t < cutoffMs) continue;
      }
      const key = item.headline.toLowerCase();
      if (candidateMap.has(key)) continue;
      candidateMap.set(key, {
        id: item.id,
        headline: item.headline,
        summary: item.summary,
        similarity: item.similarity,
        news_url: item.news_url,
        news_platform: item.news_platform,
        published_at: item.published_at,
      });
    }
    for (const hit of neonHits) {
      const key = hit.headline.toLowerCase();
      if (candidateMap.has(key)) continue;
      candidateMap.set(key, hit);
    }

    const candidates = [...candidateMap.values()]
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, MAX_CANDIDATES);

    const outcomeLabels = resolveOutcomeLabels({
      headline: marketHeadline,
      eventTitle: meta?.event_title ?? null,
      groupItemTitle: meta?.group_item_title ?? null,
    });

    type ImpactRow = {
      direction: string;
      confidence: number;
      reason: string;
      trade_hint: string | null;
      similarity: number;
      news_id: string;
      news_headline: string;
      news_url: string | null;
      news_platform: string;
    };

    const scored = await scoreNewsImpacts({
      marketHeadline,
      marketRules,
      yesLabel: outcomeLabels.yesLabel,
      noLabel: outcomeLabels.noLabel,
      marketKind: plan.market_kind,
      asOfDate,
      news: candidates.map((news) => ({
        headline: news.headline,
        summary: news.summary,
        publishedAt: news.published_at ?? null,
      })),
    });

    const impacts: ImpactRow[] = [];
    scored.forEach((impact, index) => {
      if (!impact.relevant) return;
      const news = candidates[index]!;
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
    });

    const background = await wikiPromise;

    const verdictResult = await scoreMarketVerdict({
      marketHeadline,
      marketRules,
      yesPrice: meta?.yes_price ?? null,
      noPrice: meta?.no_price ?? null,
      impacts: impacts.map((i) => ({
        direction: i.direction,
        confidence: i.confidence,
        reason: i.reason,
        news_headline: i.news_headline,
      })),
      background: background.map((p) => ({
        title: p.title,
        extract: p.extract,
      })),
      evidenceMode: plan.evidence_mode,
      marketKind: plan.market_kind,
      asOfDate,
    });

    const verdict = {
      stance: verdictResult.stance,
      confidence: verdictResult.confidence,
      summary: verdictResult.summary,
      drivers: verdictResult.drivers ?? [],
      analysis: verdictResult.analysis,
    };

    const yesPrice = meta?.yes_price ?? null;
    const ledger = await commitVerdict({
      conditionId: meta?.contract_id ?? decodeURIComponent(conditionId),
      eventSlug: meta?.event_slug ?? eventSlug,
      headline: marketHeadline,
      stance: verdict.stance,
      confidence: verdict.confidence,
      yesPrice,
      evidence: buildEvidence({
        conditionId: meta?.contract_id ?? decodeURIComponent(conditionId),
        headline: marketHeadline,
        asOf: asOf.toISOString(),
        yesPrice,
        verdict,
        impacts,
        background,
      }),
    });

    const thinEvidence =
      plan.evidence_mode === "thin" || plan.evidence_mode === "form_and_news";

    let message: string;
    if (candidates.length === 0 && background.length === 0) {
      message = "No related news or background found.";
    } else if (candidates.length === 0) {
      message = thinEvidence
        ? "Background found, but not enough related news to lean."
        : "Background found; no related news yet.";
    } else {
      message =
        impacts.length === 1
          ? "Found 1 related headline."
          : `Found ${impacts.length} related headlines.`;
    }

    // Keep response user-facing — no provider / planner / query internals.
    return Response.json({
      ok: true,
      linked: impacts.length,
      impacts,
      background,
      verdict,
      ledger,
      thin_evidence: thinEvidence,
      message,
    });
  } catch (error) {
    console.error("[analyze]", error);
    return Response.json(
      { ok: false, error: "Analysis failed. Please try again." },
      { status: 500 }
    );
  }
}
