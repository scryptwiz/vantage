import { fetchAllowlistedRss } from "@/lib/adapters/rss";
import { assertCronAuthorized } from "@/lib/cron-auth";
import { upsertUnifiedEvents } from "@/lib/events-store";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const unauthorized = assertCronAuthorized(request);
  if (unauthorized) return unauthorized;

  try {
    const { events, feeds } = await fetchAllowlistedRss();
    const result = await upsertUnifiedEvents(events);
    const feedErrors = feeds.filter((f) => !f.ok);
    return Response.json({
      ok: true,
      source: "rss",
      fetched: events.length,
      feeds,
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
