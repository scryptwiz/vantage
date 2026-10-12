import { sql } from "@/lib/db";
import { embedTexts, toVectorLiteral } from "@/lib/gemini";

type PendingRow = {
  id: string;
  headline: string;
  summary: string;
};

/** Embed news rows missing vectors. Shared by /api/ingest/embed and /api/ingest/news. */
export async function embedPendingNews(limit = 12): Promise<{
  embedded: number;
  fetched: number;
}> {
  const take = Math.min(Math.max(limit, 1), 24);
  const db = sql();

  const pending = (await db`
    SELECT id, headline, summary
    FROM unified_events
    WHERE embedding IS NULL
      AND source_type = 'news'
    ORDER BY published_at DESC
    LIMIT ${take}
  `) as PendingRow[];

  if (pending.length === 0) {
    return { embedded: 0, fetched: 0 };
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

  return { embedded, fetched: pending.length };
}
