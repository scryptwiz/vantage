import { sql } from "@/lib/db";
import { sanitizeNullableText, sanitizeText } from "@/lib/sanitize-text";
import type { NewsMeta, UnifiedEvent } from "@/types/unified-event";

function sanitizeNewsMeta(meta: NewsMeta | undefined): NewsMeta | null {
  if (!meta?.url) return null;
  return {
    url: sanitizeText(meta.url),
    ...(meta.image_url
      ? { image_url: sanitizeText(meta.image_url) }
      : {}),
    ...(meta.author ? { author: sanitizeText(meta.author) } : {}),
  };
}

function sanitizeEvent(event: UnifiedEvent): UnifiedEvent {
  const news_meta = sanitizeNewsMeta(event.news_meta) ?? undefined;
  return {
    ...event,
    headline: sanitizeText(event.headline),
    summary: sanitizeText(event.summary),
    body_text: sanitizeNullableText(event.body_text) ?? undefined,
    source_platform: sanitizeText(event.source_platform),
    content_hash: sanitizeText(event.content_hash),
    sector: event.sector.map(sanitizeText),
    entities: event.entities.map(sanitizeText),
    geo_tags: event.geo_tags.map(sanitizeText),
    keywords: event.keywords.map(sanitizeText),
    news_meta,
  };
}

async function upsertOne(
  event: UnifiedEvent
): Promise<{ id: string; inserted: boolean }> {
  if (event.source_type !== "news") {
    throw new Error(
      `Neon only stores news (got ${event.source_type}). Markets stay on Polymarket.`
    );
  }

  const clean = sanitizeEvent(event);
  const newsMetaJson = clean.news_meta
    ? JSON.stringify(clean.news_meta)
    : null;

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
      ${clean.id}::uuid,
      ${clean.source_type},
      ${clean.source_platform},
      ${clean.headline},
      ${clean.summary},
      ${clean.body_text ?? null},
      ${clean.published_at}::timestamptz,
      ${clean.ingested_at}::timestamptz,
      ${clean.sector},
      ${clean.entities},
      ${clean.geo_tags},
      ${clean.keywords},
      NULL,
      ${newsMetaJson}::jsonb,
      ${clean.content_hash},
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
    id: row?.id ?? clean.id,
    inserted: Boolean(row?.inserted),
  };
}

// Upsert news into Neon (markets are never stored).
export async function upsertUnifiedEvents(
  events: UnifiedEvent[]
): Promise<{
  inserted: number;
  updated: number;
  failed: number;
  ids: string[];
  errors: string[];
}> {
  let inserted = 0;
  let updated = 0;
  let failed = 0;
  const ids: string[] = [];
  const errors: string[] = [];

  for (const event of events) {
    try {
      const row = await upsertOne(event);
      ids.push(row.id);
      if (row.inserted) inserted += 1;
      else updated += 1;
    } catch (error) {
      failed += 1;
      const message = error instanceof Error ? error.message : "upsert failed";
      errors.push(`${event.source_platform}: ${message}`);
    }
  }

  return { inserted, updated, failed, ids, errors: errors.slice(0, 8) };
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
