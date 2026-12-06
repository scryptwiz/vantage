import { fetchAllowlistedX } from "@/lib/adapters/x";
import { assertCronAuthorized } from "@/lib/cron-auth";
import { upsertUnifiedEvents } from "@/lib/events-store";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * X recent-search ingest (no RSS, no embed). Useful for smoke-testing social feeds.
 * Reddit is deferred until OAuth credentials are available.
 */
export async function POST(request: Request) {
  const unauthorized = assertCronAuthorized(request);
  if (unauthorized) return unauthorized;

  try {
    const x = await fetchAllowlistedX();
    const result = await upsertUnifiedEvents(x.events);
    const feedErrors = x.feeds.filter((f) => !f.ok);

    return Response.json({
      ok: true,
      source: "social",
      fetched: x.events.length,
      fetched_x: x.events.length,
      feeds: x.feeds,
      feed_errors: feedErrors.length,
      ...result,
      ingested: result.inserted,
      skipped: result.updated,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ingest failed";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
