import { listUnifiedEvents } from "@/lib/events-store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const limit = Number(url.searchParams.get("limit") ?? "50");
    const sourceType = url.searchParams.get("source_type") ?? undefined;

    const events = await listUnifiedEvents({
      limit: Number.isFinite(limit) ? limit : 50,
      sourceType: sourceType ?? undefined,
    });

    return Response.json({ ok: true, count: events.length, events });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Query failed";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
