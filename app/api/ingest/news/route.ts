import { fetchAllowlistedReddit } from "@/lib/adapters/reddit";
import { fetchAllowlistedRss } from "@/lib/adapters/rss";
import { fetchAllowlistedX } from "@/lib/adapters/x";
import { assertCronAuthorized } from "@/lib/cron-auth";
import { upsertUnifiedEvents } from "@/lib/events-store";
import { embedPendingNews } from "@/lib/news-embed";

export const runtime = "nodejs";
/** RSS + optional X/Reddit + embed — needs headroom on Pro; Hobby still caps lower. */
export const maxDuration = 300;

/**
 * Combined news pipeline: RSS + optional X + Reddit (Monid) upsert, then embed.
 * X only runs when X_INGEST_ENABLED=true (recent-search credits are expensive).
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

    const [rss, x, reddit] = await Promise.all([
      fetchAllowlistedRss(),
      fetchAllowlistedX(),
      fetchAllowlistedReddit(),
    ]);

    const events = [...rss.events, ...x.events, ...reddit.events];
    const feeds = [...rss.feeds, ...x.feeds, ...reddit.feeds];
    const upsert = await upsertUnifiedEvents(events);
    // Only hard-fail when nothing could be stored.
    if (events.length > 0 && upsert.inserted + upsert.updated === 0) {
      return Response.json(
        {
          ok: false,
          error: upsert.errors[0] ?? "All upserts failed",
          fetched: events.length,
          upsert_errors: upsert.errors,
        },
        { status: 500 }
      );
    }

    const embed = await embedPendingNews(embedLimit);
    const feedErrors = feeds.filter((f) => !f.ok);

    return Response.json({
      ok: true,
      source: "news",
      fetched: events.length,
      fetched_rss: rss.events.length,
      fetched_x: x.events.length,
      fetched_reddit: reddit.events.length,
      feeds,
      feed_errors: feedErrors.length,
      inserted: upsert.inserted,
      updated: upsert.updated,
      failed: upsert.failed,
      upsert_errors: upsert.errors,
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
