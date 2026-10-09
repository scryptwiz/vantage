import { assertCronAuthorized } from "@/lib/cron-auth";
import { sql } from "@/lib/db";
import { embedTexts, toVectorLiteral } from "@/lib/gemini";

export const runtime = "nodejs";
export const maxDuration = 60;

type PendingRow = {
  id: string;
  headline: string;
  summary: string;
};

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
    const db = sql();

    const pending = (await db`
      SELECT id, headline, summary
      FROM unified_events
      WHERE embedding IS NULL
        AND source_type = 'news'
      ORDER BY published_at DESC
      LIMIT ${limit}
    `) as PendingRow[];

    if (pending.length === 0) {
      return Response.json({ ok: true, embedded: 0, fetched: 0 });
    }

    const vectors = await embedTexts(
      pending.map((row) => `${row.headline}\n\n${row.summary}`.trim())
    );

    let embedded = 0;
    for (let i = 0; i < pending.length; i++) {
      const row = pending[i]!;
      const values = vectors[i];
      if (!values?.length) continue;
      const lit = toVectorLiteral(values);
      await db`
        UPDATE unified_events
        SET embedding = ${lit}::vector, updated_at = NOW()
        WHERE id = ${row.id}::uuid
      `;
      embedded += 1;
    }

    return Response.json({ ok: true, embedded, fetched: pending.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Embed failed";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
