import { sql } from "@/lib/db";
import { getAuthority } from "@/lib/solana/authority";
import { explorerTxUrl } from "@/lib/solana/connection";
import {
  canonicalJson,
  ledgerMode,
  recordVerdict,
  sha256Hex,
  type LedgerMode,
  type LedgerStance,
} from "@/lib/solana/ledger";

const DEDUPE_HOURS = 6;

export type LedgerInfo = {
  mode: LedgerMode;
  signature: string;
  explorerUrl: string;
  pda: string | null;
  evidenceHash: string;
  /** Canonical JSON that hashes to evidenceHash — lets the browser verify. */
  evidence: string;
  committedAt: string;
  reused: boolean;
};

export type VerdictRecordRow = {
  id: string;
  condition_id: string;
  event_slug: string | null;
  headline: string;
  stance: LedgerStance;
  confidence: number;
  yes_price: number | null;
  evidence_json: unknown;
  evidence_hash: string;
  ledger_mode: LedgerMode;
  pda: string | null;
  onchain_index: number | null;
  signature: string;
  resolved: boolean;
  outcome: "yes" | "no" | null;
  correct: boolean | null;
  brier: number | null;
  resolve_signature: string | null;
  resolved_at: string | null;
  created_at: string;
};

function toInfo(row: VerdictRecordRow, reused: boolean): LedgerInfo {
  return {
    mode: row.ledger_mode,
    signature: row.signature,
    explorerUrl: explorerTxUrl(row.signature),
    pda: row.pda,
    evidenceHash: row.evidence_hash,
    evidence: canonicalJson(row.evidence_json),
    committedAt: row.created_at,
    reused,
  };
}

export function buildEvidence(input: {
  conditionId: string;
  headline: string;
  asOf: string;
  yesPrice: number | null;
  verdict: { stance: string; confidence: number; summary: string; drivers: string[] };
  impacts: Array<{ news_headline: string; news_url: string | null; direction: string; confidence: number }>;
  background: Array<{ title: string }>;
}) {
  return {
    v: 1,
    market: { condition_id: input.conditionId, headline: input.headline },
    as_of: input.asOf,
    yes_price: input.yesPrice,
    verdict: {
      stance: input.verdict.stance,
      confidence: Math.round(input.verdict.confidence * 10_000) / 10_000,
      summary: input.verdict.summary,
      drivers: input.verdict.drivers,
    },
    evidence: input.impacts.map((i) => ({
      headline: i.news_headline,
      url: i.news_url,
      direction: i.direction,
      confidence: Math.round(i.confidence * 10_000) / 10_000,
    })),
    background: input.background.map((b) => b.title),
  };
}

async function recentRecord(conditionId: string): Promise<VerdictRecordRow | null> {
  const rows = (await sql()`
    SELECT id::text, condition_id, event_slug, headline, stance, confidence, yes_price,
           evidence_json, evidence_hash, ledger_mode, pda, onchain_index, signature,
           resolved, outcome, correct, brier, resolve_signature,
           resolved_at::text, created_at::text
    FROM verdict_records
    WHERE condition_id = ${conditionId}
      AND created_at > NOW() - (${DEDUPE_HOURS} * INTERVAL '1 hour')
    ORDER BY created_at DESC
    LIMIT 1
  `) as VerdictRecordRow[];
  return rows[0] ?? null;
}

/**
 * Commit a verdict to Solana (program or memo) and persist the evidence.
 * Returns null when no authority is configured or the chain call fails —
 * the caller still returns the verdict.
 */
export async function commitVerdict(input: {
  conditionId: string;
  eventSlug: string | null;
  headline: string;
  stance: LedgerStance;
  confidence: number;
  yesPrice: number | null;
  evidence: ReturnType<typeof buildEvidence>;
}): Promise<LedgerInfo | null> {
  if (!getAuthority()) return null;
  try {
    const existing = await recentRecord(input.conditionId);
    if (existing) return toInfo(existing, true);

    const evidenceCanonical = canonicalJson(input.evidence);
    const evidenceHash = sha256Hex(evidenceCanonical);
    const receipt = await recordVerdict({
      conditionId: input.conditionId,
      stance: input.stance,
      confidence: input.confidence,
      yesPrice: input.yesPrice,
      evidenceHash,
    });

    const rows = (await sql()`
      INSERT INTO verdict_records (
        condition_id, event_slug, headline, stance, confidence, yes_price,
        evidence_json, evidence_hash, ledger_mode, pda, onchain_index, signature
      ) VALUES (
        ${input.conditionId}, ${input.eventSlug}, ${input.headline}, ${input.stance},
        ${input.confidence}, ${input.yesPrice}, ${JSON.stringify(input.evidence)}::jsonb,
        ${evidenceHash}, ${receipt.mode}, ${receipt.pda}, ${receipt.index}, ${receipt.signature}
      )
      RETURNING id::text, condition_id, event_slug, headline, stance, confidence, yes_price,
                evidence_json, evidence_hash, ledger_mode, pda, onchain_index, signature,
                resolved, outcome, correct, brier, resolve_signature,
                resolved_at::text, created_at::text
    `) as VerdictRecordRow[];
    return toInfo(rows[0]!, false);
  } catch (error) {
    console.error(`[ledger] commit failed (${ledgerMode()})`, error);
    return null;
  }
}

export async function listVerdictRecords(limit = 200): Promise<VerdictRecordRow[]> {
  try {
    return (await sql()`
      SELECT id::text, condition_id, event_slug, headline, stance, confidence, yes_price,
             evidence_json, evidence_hash, ledger_mode, pda, onchain_index, signature,
             resolved, outcome, correct, brier, resolve_signature,
             resolved_at::text, created_at::text
      FROM verdict_records
      ORDER BY created_at DESC
      LIMIT ${limit}
    `) as VerdictRecordRow[];
  } catch {
    return [];
  }
}
