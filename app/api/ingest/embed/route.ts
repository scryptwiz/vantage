import { assertCronAuthorized } from "@/lib/cron-auth";
import { embedPendingNews } from "@/lib/news-embed";

export const runtime = "nodejs";
export const maxDuration = 60;

// Embed news rows only — markets are not stored in Neon.
export async function POST(request: Request) {
  const unauthorized = assertCronAuthorized(request);
  if (unauthorized) return unauthorized;

  try {
    const url = new URL(request.url);
    const limit = Math.min(
      Number(url.searchParams.get("limit") ?? "12") || 12,
      24
    );
    const result = await embedPendingNews(limit);
    return Response.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Embed failed";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
