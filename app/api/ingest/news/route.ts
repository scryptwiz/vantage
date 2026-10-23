import { fetchAllowlistedRss } from "@/lib/adapters/rss";
import { assertCronAuthorized } from "@/lib/cron-auth";
import { upsertUnifiedEvents } from "@/lib/events-store";
import { embedPendingNews } from "@/lib/news-embed";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * Combined news pipeline: RSS upsert then embed pending rows.
 * Prefer this for cron: one call keeps the corpus searchable.
 */
export async function POST(request: Request) {
  const unauthorized = assertCronAuthorized(request);
  if (unauthorized) return unauthorized;

  try {
    const url = new URL(request.url);
    const embedLimit = Math.min(
      Number(url.searchParams.get("limit") ?? "24") || 24,
      24
    );

    const { events, feeds } = await fetchAllowlistedRss();
    const upsert = await upsertUnifiedEvents(events);
    const embed = await embedPendingNews(embedLimit);
    const feedErrors = feeds.filter((f) => !f.ok);

    return Response.json({
      ok: true,
      source: "news",
      fetched: events.length,
      feeds,
      feed_errors: feedErrors.length,
      inserted: upsert.inserted,
      updated: upsert.updated,
      ingested: upsert.inserted,
      skipped: upsert.updated,
      embedded: embed.embedded,
      embed_fetched: embed.fetched,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ingest failed";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
