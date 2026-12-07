import { PublicKey } from "@solana/web3.js";
import { fetchPolymarketMarketByConditionId } from "@/lib/adapters/polymarket";
import { sql } from "@/lib/db";
import { readOnlyPmAmm, signingPmAmm } from "@/lib/pm-amm/client";
import { getAuthority } from "@/lib/solana/authority";
import { resolveVerdict, type LedgerOutcome, type LedgerStance } from "@/lib/solana/ledger";

export type ResolveSummary = {
  checked: number;
  verdictsResolved: number;
  mirrorsResolved: number;
  errors: string[];
};

/** Official Polymarket outcome, or null while the market is still live. */
export async function polymarketOutcome(
  conditionId: string,
  eventSlug: string | null
): Promise<LedgerOutcome | null> {
  const event = await fetchPolymarketMarketByConditionId(conditionId, { eventSlug });
  const meta = event?.market_meta;
  if (!meta) return null;
  const yes = meta.yes_price ?? null;
  const no = meta.no_price ?? null;
  if (yes == null || no == null) return null;
  // Closed markets settle at 1/0; open markets only count once fully pinned.
  const threshold = meta.closed ? 0.95 : 0.995;
  if (yes >= threshold) return "yes";
  if (no >= threshold) return "no";
  return null;
}

/** Scoring that mirrors the onchain program (stay_away is resolved but unscored). */
export function scoreVerdict(
  stance: LedgerStance,
  confidence: number,
  outcome: LedgerOutcome
): { correct: boolean | null; brier: number | null } {
  if (stance === "stay_away") return { correct: null, brier: null };
  const pYes = stance === "lean_yes" ? confidence : 1 - confidence;
  const o = outcome === "yes" ? 1 : 0;
  return {
    correct: (stance === "lean_yes") === (outcome === "yes"),
    brier: Math.round((pYes - o) ** 2 * 10_000) / 10_000,
  };
}

export async function resolveLedger(): Promise<ResolveSummary> {
  const summary: ResolveSummary = { checked: 0, verdictsResolved: 0, mirrorsResolved: 0, errors: [] };
  if (!getAuthority()) {
    summary.errors.push("LEDGER_AUTHORITY_SECRET is not set");
    return summary;
  }

  const verdicts = (await sql()`
    SELECT id::text, condition_id, event_slug, stance, confidence, pda, signature
    FROM verdict_records
    WHERE resolved = false
    ORDER BY created_at ASC
    LIMIT 100
  `) as Array<{
    id: string;
    condition_id: string;
    event_slug: string | null;
    stance: LedgerStance;
    confidence: number;
    pda: string | null;
    signature: string;
  }>;

  const mirrors = (await sql()`
    SELECT condition_id, event_slug, market_pda
    FROM mirrored_markets
    WHERE resolved = false
    ORDER BY end_at ASC
    LIMIT 50
  `) as Array<{ condition_id: string; event_slug: string | null; market_pda: string }>;

  const outcomes = new Map<string, LedgerOutcome | null>();
  const outcomeFor = async (conditionId: string, slug: string | null) => {
    if (!outcomes.has(conditionId)) {
      summary.checked += 1;
      outcomes.set(conditionId, await polymarketOutcome(conditionId, slug).catch(() => null));
    }
    return outcomes.get(conditionId) ?? null;
  };

  for (const v of verdicts) {
    const outcome = await outcomeFor(v.condition_id, v.event_slug);
    if (!outcome) continue;
    try {
      const sig = await resolveVerdict({ pda: v.pda, recordSignature: v.signature, outcome });
      const { correct, brier } = scoreVerdict(v.stance, Number(v.confidence), outcome);
      await sql()`
        UPDATE verdict_records
        SET resolved = true, outcome = ${outcome}, correct = ${correct}, brier = ${brier},
            resolve_signature = ${sig}, resolved_at = now()
        WHERE id = ${v.id}::bigint
      `;
      summary.verdictsResolved += 1;
    } catch (e) {
      summary.errors.push(`verdict ${v.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  const reader = readOnlyPmAmm();
  const signer = signingPmAmm(getAuthority()!);
  const now = Math.floor(Date.now() / 1000);
  for (const m of mirrors) {
    const outcome = await outcomeFor(m.condition_id, m.event_slug);
    if (!outcome) continue;
    try {
      const pk = new PublicKey(m.market_pda);
      const account = await reader.fetchMarket(pk);
      if (!account) continue;
      let sig: string | null = null;
      if (!account.resolved) {
        // pm-AMM only accepts resolution after the market's end time.
        if (account.endTs.toNumber() > now) continue;
        sig = await signer.send.resolveMarket(pk, outcome);
      }
      await sql()`
        UPDATE mirrored_markets
        SET resolved = true, outcome = ${outcome}, resolve_signature = ${sig}
        WHERE market_pda = ${m.market_pda}
      `;
      summary.mirrorsResolved += 1;
    } catch (e) {
      summary.errors.push(`mirror ${m.market_pda}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  return summary;
}
