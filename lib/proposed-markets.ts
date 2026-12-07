import { sql } from "@/lib/db";

export type TargetVenue =
  | "unspecified"
  | "polymarket"
  | "jupiter"
  | "predict"
  | "kash"
  | "world";

export type ProposedMarket = {
  id: string;
  question: string;
  resolution_notes: string | null;
  source_news_id: string | null;
  source_headline: string | null;
  source_url: string | null;
  source_platform: string | null;
  target_venue: TargetVenue;
  status: "draft" | "staged" | "launched";
  end_at: string | null;
  market_pda: string | null;
  creator_wallet: string | null;
  created_at: string;
};

export const TARGET_VENUE_LABELS: Record<TargetVenue, string> = {
  unspecified: "Decide later",
  polymarket: "Polymarket",
  jupiter: "Jupiter",
  predict: "PREDICT",
  kash: "Kash",
  world: "World",
};

export async function listProposedMarkets(limit = 100): Promise<ProposedMarket[]> {
  try {
    return (await sql()`
      SELECT id::text AS id, question, resolution_notes,
             source_news_id, source_headline, source_url, source_platform,
             target_venue, status, end_at::text AS end_at, market_pda,
             creator_wallet, created_at::text AS created_at
      FROM proposed_markets
      ORDER BY created_at DESC
      LIMIT ${limit}
    `) as ProposedMarket[];
  } catch {
    return [];
  }
}

export async function listProposedMarketsForWallet(
  wallet: string,
  limit = 100
): Promise<ProposedMarket[]> {
  const creator = wallet.trim();
  if (!creator) return [];
  try {
    return (await sql()`
      SELECT id::text AS id, question, resolution_notes,
             source_news_id, source_headline, source_url, source_platform,
             target_venue, status, end_at::text AS end_at, market_pda,
             creator_wallet, created_at::text AS created_at
      FROM proposed_markets
      WHERE creator_wallet = ${creator}
      ORDER BY created_at DESC
      LIMIT ${limit}
    `) as ProposedMarket[];
  } catch {
    return [];
  }
}

export async function createProposedMarket(input: {
  question: string;
  resolutionNotes?: string | null;
  sourceNewsId?: string | null;
  sourceHeadline?: string | null;
  sourceUrl?: string | null;
  sourcePlatform?: string | null;
  targetVenue?: TargetVenue;
  endAt?: string | null;
  status?: ProposedMarket["status"];
  marketPda?: string | null;
  creatorWallet: string;
}): Promise<ProposedMarket | null> {
  const question = input.question.trim();
  const creatorWallet = input.creatorWallet.trim();
  if (!question || !creatorWallet) return null;
  const venue = input.targetVenue ?? "unspecified";
  const status = input.status ?? "draft";
  try {
    const rows = (await sql()`
      INSERT INTO proposed_markets
        (question, resolution_notes, source_news_id, source_headline, source_url,
         source_platform, target_venue, end_at, status, market_pda, creator_wallet)
      VALUES
        (${question}, ${input.resolutionNotes?.trim() || null},
         ${input.sourceNewsId ?? null}, ${input.sourceHeadline ?? null},
         ${input.sourceUrl ?? null}, ${input.sourcePlatform ?? null},
         ${venue}, ${input.endAt ?? null}, ${status}, ${input.marketPda ?? null},
         ${creatorWallet})
      RETURNING id::text AS id, question, resolution_notes,
                source_news_id, source_headline, source_url, source_platform,
                target_venue, status, end_at::text AS end_at, market_pda,
                creator_wallet, created_at::text AS created_at
    `) as ProposedMarket[];
    return rows[0] ?? null;
  } catch (e) {
    console.error("[proposed_markets] insert failed", e);
    return null;
  }
}

export async function markProposedLaunched(
  id: string,
  marketPda: string
): Promise<ProposedMarket | null> {
  try {
    const rows = (await sql()`
      UPDATE proposed_markets
      SET status = 'launched', market_pda = ${marketPda}
      WHERE id = ${id}::bigint
      RETURNING id::text AS id, question, resolution_notes,
                source_news_id, source_headline, source_url, source_platform,
                target_venue, status, end_at::text AS end_at, market_pda,
                creator_wallet, created_at::text AS created_at
    `) as ProposedMarket[];
    return rows[0] ?? null;
  } catch (e) {
    console.error("[proposed_markets] launch update failed", e);
    return null;
  }
}
