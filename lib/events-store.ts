import { sql } from "@/lib/db";
import type { UnifiedEvent } from "@/types/unified-event";

async function upsertOne(
  event: UnifiedEvent
): Promise<{ id: string; inserted: boolean }> {
  if (event.source_type !== "news") {
    throw new Error(
      `Neon only stores news (got ${event.source_type}). Markets stay on Polymarket.`
    );
  }

  const db = sql();
  const rows = await db`
    INSERT INTO unified_events (
      id,
      source_type,
      source_platform,
      headline,
      summary,
      body_text,
      published_at,
      ingested_at,
      sector,
      entities,
      geo_tags,
      keywords,
      market_meta,
      news_meta,
      content_hash,
      updated_at
    ) VALUES (
      ${event.id}::uuid,
      ${event.source_type},
      ${event.source_platform},
      ${event.headline},
      ${event.summary},
      ${event.body_text ?? null},
      ${event.published_at}::timestamptz,
      ${event.ingested_at}::timestamptz,
      ${event.sector},
      ${event.entities},
      ${event.geo_tags},
      ${event.keywords},
      NULL,
      ${event.news_meta ? JSON.stringify(event.news_meta) : null}::jsonb,
      ${event.content_hash},
      NOW()
    )
    ON CONFLICT (content_hash) DO UPDATE SET
      headline = EXCLUDED.headline,
      summary = EXCLUDED.summary,
      body_text = EXCLUDED.body_text,
      published_at = EXCLUDED.published_at,
      ingested_at = EXCLUDED.ingested_at,
      sector = EXCLUDED.sector,
      entities = EXCLUDED.entities,
      geo_tags = EXCLUDED.geo_tags,
      keywords = EXCLUDED.keywords,
      news_meta = EXCLUDED.news_meta,
      updated_at = NOW()
    RETURNING id::text AS id, (xmax = 0) AS inserted
  `;

  const row = rows[0] as { id?: string; inserted?: boolean } | undefined;
  return {
    id: row?.id ?? event.id,
    inserted: Boolean(row?.inserted),
  };
}

// Upsert news into Neon (markets are never stored).
export async function upsertUnifiedEvents(
  events: UnifiedEvent[]
): Promise<{ inserted: number; updated: number; ids: string[] }> {
  let inserted = 0;
  let updated = 0;
  const ids: string[] = [];

  for (const event of events) {
    const row = await upsertOne(event);
    ids.push(row.id);
    if (row.inserted) inserted += 1;
    else updated += 1;
  }

  return { inserted, updated, ids };
}

export async function listUnifiedEvents(options: {
  limit?: number;
  sourceType?: string;
}): Promise<Record<string, unknown>[]> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
  const db = sql();
  const sourceType = options.sourceType ?? "news";

  return db`
    SELECT
      id,
      source_type,
      source_platform,
      headline,
      summary,
      body_text,
      published_at,
      ingested_at,
      sector,
      entities,
      geo_tags,
      keywords,
      news_meta,
      content_hash
    FROM unified_events
    WHERE source_type = ${sourceType}
    ORDER BY published_at DESC
    LIMIT ${limit}
  `;
}
