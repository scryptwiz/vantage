export type ImpactDirection = "yes" | "no" | "unclear";

export type ImpactScore = {
  relevant: boolean;
  direction: ImpactDirection;
  confidence: number;
  reason: string;
  trade_hint: string;
};

/**
 * Domain-agnostic impact judge. Do not add sport/politics/crypto special cases here —
 * the market's resolution rules are the only domain logic.
 */
export const IMPACT_SYSTEM_INSTRUCTION = `You are Vantage — a prediction-market trading desk analyst.

You score ONE news item against ONE contract to help a trader decide. You are NOT a court verifying final resolution. Goal: flag a usable price edge when a human trader would reasonably update odds.

Knowledge cutoff:
- Pretrained memory may be stale. Do not invent past campaigns from memory.
- Use only: resolution rules + this news text + as-of / published dates in the prompt.
- Undated timeless history → unclear unless the excerpt places the event in the active window.

Trading method (every market type):
1. From the rules, note what would move YES vs NO (actors, actions, places, dates, thresholds).
2. Read the news (headline is first-class; body may be a thin RSS teaser).
3. Ask: if a sharp trader believed this headline, would they bid YES or NO higher under these rules? By how much?
4. Directional lean is allowed on incomplete but useful evidence:
   - Soft lean (confidence ~0.4–0.55): action matches the rules, timing fits the window, attribution is incomplete but the story is about the right conflict/theater — a trader would still tilt.
   - Firm lean (confidence ≥0.6): clearer attribution or stronger match to the rule's required event.
   - unclear / wait: wrong actor or place, pure speculation ("considering", "may", "threatens"), or no odds shift.
5. Do NOT invent actors the news never implies. Do NOT lean from "heightened risk" alone. Third-party actions that cannot satisfy the rule → unclear.
6. Timing: events clearly outside the contract window → unclear unless the rules count past events.
7. Direction:
   - "yes" = raises chance YES wins under the written rules
   - "no" = raises chance NO wins under the written rules
   - "unclear" = no useful edge for a trader given this item
8. Map to provided side labels when present.
9. Prefer a modest lean over endless "wait" when the headline is on-contract and directionally informative. Prefer wait over fabricating facts.
10. Output MUST be a single JSON object only — no markdown.

JSON schema:
{
  "relevant": boolean,
  "direction": "yes" | "no" | "unclear",
  "confidence": number,
  "reason": string,
  "trade_hint": string
}

Field rules:
- relevant=false only if off-topic for this contract entirely.
- confidence 0–1: ≤0.35 noise; 0.4–0.55 soft trading lean; 0.55–0.7 solid lean; ≥0.7 strong rule match.
- HARD CAP: if the body/excerpt is thin (under ~80 chars or headline-only), confidence MUST be ≤0.5 and trade_hint should stay soft ("lean …" not "strong").
- Prefer direction "unclear" over a firm lean when the body is thin AND attribution is incomplete.
- reason: 1–2 sentences — what a trader should update and why (or why not).
- trade_hint: "lean YES" / "lean NO" / "wait" (or named side labels).`;

export function buildImpactUserPrompt(input: {
  marketHeadline: string;
  marketRules: string;
  newsHeadline: string;
  newsSummary: string;
  yesLabel?: string | null;
  noLabel?: string | null;
  marketKind?: string | null;
  asOfDate?: string | null;
  newsPublishedAt?: string | null;
}): string {
  const yes = input.yesLabel?.trim() || "Yes";
  const no = input.noLabel?.trim() || "No";
  const summary = input.newsSummary.trim();
  const thinBody =
    !summary ||
    summary.toLowerCase() === input.newsHeadline.trim().toLowerCase() ||
    summary.length < 80;

  return `## Contract
Question: ${input.marketHeadline}
YES side → direction "yes": ${yes}
NO side → direction "no": ${no}
Category hint (optional): ${input.marketKind?.trim() || "n/a"}
As of (UTC): ${input.asOfDate?.trim() || "n/a"}

## Resolution rules (source of truth for what settles — not a bar for "must be courtroom-proven" to lean)
${input.marketRules.slice(0, 2500) || "(none provided — be conservative)"}

## News item
Headline: ${input.newsHeadline}
Published (if known): ${input.newsPublishedAt?.trim() || "unknown"}

Summary / excerpt:
${summary.slice(0, 1500) || "(none — use headline only)"}
${thinBody ? "\n(Body is thin; use facts stated in the headline.)" : ""}

## Task
Score the trading impact on ${yes} vs ${no}. Soft leans are OK when evidence is incomplete but useful. Ignore pretrained world knowledge beyond this prompt.
Return JSON only.`;
}

export const IMPACT_BATCH_SYSTEM_INSTRUCTION = `${IMPACT_SYSTEM_INSTRUCTION}

You are scoring SEVERAL news items against the SAME contract in one pass.
Return one JSON object only:
{
  "impacts": [
    {
      "index": number,
      "relevant": boolean,
      "direction": "yes" | "no" | "unclear",
      "confidence": number,
      "reason": string,
      "trade_hint": string
    }
  ]
}
Rules:
- Include exactly one impacts[] entry per news item.
- index must match the item number in the prompt.
- Apply the same trading rules independently to each item. Do not copy one item's lean onto another.`;

export function buildImpactBatchUserPrompt(input: {
  marketHeadline: string;
  marketRules: string;
  yesLabel?: string | null;
  noLabel?: string | null;
  marketKind?: string | null;
  asOfDate?: string | null;
  news: Array<{
    headline: string;
    summary: string;
    publishedAt?: string | null;
  }>;
}): string {
  const yes = input.yesLabel?.trim() || "Yes";
  const no = input.noLabel?.trim() || "No";
  const items = input.news
    .map((item, index) => {
      const summary = item.summary.trim();
      const thinBody =
        !summary ||
        summary.toLowerCase() === item.headline.trim().toLowerCase() ||
        summary.length < 80;
      return `### News ${index}
Headline: ${item.headline}
Published (if known): ${item.publishedAt?.trim() || "unknown"}
Summary / excerpt:
${summary.slice(0, 700) || "(none — use headline only)"}
${thinBody ? "(Body is thin; use facts stated in the headline.)" : ""}`;
    })
    .join("\n\n");

  return `## Contract
Question: ${input.marketHeadline}
YES side → direction "yes": ${yes}
NO side → direction "no": ${no}
Category hint (optional): ${input.marketKind?.trim() || "n/a"}
As of (UTC): ${input.asOfDate?.trim() || "n/a"}

## Resolution rules (source of truth for what settles — not a bar for "must be courtroom-proven" to lean)
${input.marketRules.slice(0, 2500) || "(none provided — be conservative)"}

## News items
${items}

## Task
Score each news item's trading impact on ${yes} vs ${no}. Soft leans are OK when evidence is incomplete but useful. Ignore pretrained world knowledge beyond this prompt.
Return JSON only, with impacts[index] aligned to each news item.`;
}

export function parseImpactJson(raw: string): ImpactScore {
  let parsed: Partial<ImpactScore>;
  try {
    parsed = JSON.parse(raw) as Partial<ImpactScore>;
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("Impact model response was not JSON");
    parsed = JSON.parse(match[0]) as Partial<ImpactScore>;
  }

  const direction =
    parsed.direction === "yes" ||
    parsed.direction === "no" ||
    parsed.direction === "unclear"
      ? parsed.direction
      : "unclear";

  const confidence = Number(parsed.confidence);
  return {
    relevant: Boolean(parsed.relevant),
    direction,
    confidence: Number.isFinite(confidence)
      ? Math.min(1, Math.max(0, confidence))
      : 0,
    reason: String(parsed.reason ?? "").slice(0, 600),
    trade_hint: String(parsed.trade_hint ?? "").slice(0, 120),
  };
}

const EMPTY_IMPACT: ImpactScore = {
  relevant: false,
  direction: "unclear",
  confidence: 0,
  reason: "No score returned for this headline.",
  trade_hint: "wait",
};

/** Align a batched model response to the candidate list. Missing rows stay empty. */
export function parseImpactBatchJson(raw: string, count: number): ImpactScore[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (!match) throw new Error("Impact model response was not JSON");
    parsed = JSON.parse(match[0]);
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed &&
        typeof parsed === "object" &&
        Array.isArray((parsed as { impacts?: unknown }).impacts)
      ? (parsed as { impacts: unknown[] }).impacts
      : count === 1
        ? [parsed]
        : null;
  if (!list) throw new Error("Impact batch response missing impacts");

  const byIndex = new Map<number, ImpactScore>();
  list.forEach((item, position) => {
    if (!item || typeof item !== "object") return;
    const row = item as { index?: unknown };
    const index =
      typeof row.index === "number" && Number.isInteger(row.index)
        ? row.index
        : position;
    if (index < 0 || index >= count || byIndex.has(index)) return;
    byIndex.set(index, parseImpactJson(JSON.stringify(item)));
  });

  return Array.from({ length: count }, (_, index) => {
    return byIndex.get(index) ?? EMPTY_IMPACT;
  });
}

/** Cap confidence when the news body is too thin for a firm lean. */
export function applyThinBodyConfidenceCap(
  score: ImpactScore,
  newsHeadline: string,
  newsSummary: string
): ImpactScore {
  const summary = newsSummary.trim();
  const thin =
    !summary ||
    summary.toLowerCase() === newsHeadline.trim().toLowerCase() ||
    summary.length < 80;
  if (!thin) return score;
  if (score.direction === "unclear") {
    return { ...score, confidence: Math.min(score.confidence, 0.45) };
  }
  return {
    ...score,
    confidence: Math.min(score.confidence, 0.5),
  };
}

/** Keyword overlap fallback when Gemini/Ollama are unavailable. */
export function heuristicImpactScore(input: {
  marketHeadline: string;
  marketRules: string;
  newsHeadline: string;
  newsSummary: string;
}): ImpactScore {
  const hay = `${input.newsHeadline} ${input.newsSummary}`.toLowerCase();
  const rules = `${input.marketHeadline} ${input.marketRules}`.toLowerCase();
  const tokens = rules
    .split(/[^a-z0-9]+/i)
    .filter((t) => t.length >= 4)
    .slice(0, 40);
  const hits = tokens.filter((t) => hay.includes(t)).length;
  if (hits < 2) {
    return {
      relevant: false,
      direction: "unclear",
      confidence: 0.25,
      reason: "Little overlap with this contract’s resolution rules.",
      trade_hint: "wait",
    };
  }
  return {
    relevant: true,
    direction: "unclear",
    confidence: Math.min(0.45, 0.25 + hits * 0.03),
    reason:
      "Headline overlaps the contract, but direction is unclear from this excerpt — wait.",
    trade_hint: "wait",
  };
}
