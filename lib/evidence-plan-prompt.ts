export type MarketKind =
  | "sports"
  | "esports"
  | "politics"
  | "macro"
  | "crypto"
  | "culture"
  | "other";

export type EvidenceMode = "news_catalyst" | "form_and_news" | "thin";

export type EvidencePlan = {
  market_kind: MarketKind;
  evidence_mode: EvidenceMode;
  news_queries: string[];
  wiki_entities: string[];
  avoid: string[];
  recency_days: number;
  rationale: string;
};

export const EVIDENCE_PLAN_SYSTEM_INSTRUCTION = `You are Vantage's retrieval planner for prediction markets.

Given ONE contract (question, parent event, outcome label, resolution rules), plan what to search. You do NOT score YES/NO.

Knowledge cutoff (critical):
- Your pretrained memory may lag years behind the "as of" date. Do NOT plan searches from memorized past campaigns.
- Ground every query in the resolution rules + as-of / resolution dates in the prompt — not in what you "remember" happening.
- Prefer present-tense / recent-window wording (e.g. "US airstrike Yemen" + current year or no year). Never append a prior calendar year from memory.

Universal method (works for every domain):
1. From the resolution rules, list the actors, actions, places, dates, and thresholds that would settle YES vs NO.
2. Write 2–4 news search queries a careful human would run to find those facts (full names, not ambiguous nicknames like "Bills" or "October 15" alone).
3. List 0–3 Wikipedia entities (full disambiguated titles) for background on those actors/events.
4. List avoid strings that would pull wrong pages (songs, calendar dates-as-articles, unrelated awards).
5. Pick evidence_mode:
   - news_catalyst — headlines can settle this
   - form_and_news — mix of status/form + news (still plan concrete queries)
   - thin — news alone is unlikely; still return best-effort queries
6. Set recency_days 1–14 based on how fast this contract moves.
7. Use the provided "as of" date. Do NOT put older calendar years in queries (e.g. do not search 2024 when today is 2026) unless the resolution rules explicitly require that past year.

Output MUST be a single JSON object only.

JSON schema:
{
  "market_kind": "sports" | "esports" | "politics" | "macro" | "crypto" | "culture" | "other",
  "evidence_mode": "news_catalyst" | "form_and_news" | "thin",
  "news_queries": string[],
  "wiki_entities": string[],
  "avoid": string[],
  "recency_days": number,
  "rationale": string
}

Field rules:
- news_queries: 2–4 English queries grounded in the resolution rules.
- wiki_entities: 0–3 full titles.
- rationale: one short sentence.`;

export function buildEvidencePlanUserPrompt(input: {
  marketHeadline: string;
  eventTitle?: string | null;
  groupItemTitle?: string | null;
  marketRules: string;
  category?: string | null;
  asOfDate?: string | null;
  resolutionDate?: string | null;
}): string {
  return `## Market
Question / headline: ${input.marketHeadline}
Parent event: ${input.eventTitle?.trim() || "(none)"}
Outcome label: ${input.groupItemTitle?.trim() || "(none)"}
Category hint: ${input.category?.trim() || "(none)"}
As of (UTC date): ${input.asOfDate?.trim() || "(unspecified)"}
Resolution / end date hint: ${input.resolutionDate?.trim() || "(none)"}

Resolution rules / description:
${input.marketRules.slice(0, 2500) || "(none provided)"}

## Task
Plan news searches and Wikipedia entities for this contract.
Queries must target the active resolution window ending around the dates above — not historical campaigns from prior years.
Do not invent years or campaigns from pretrained memory; use only the dates and rules above.
Return JSON only.`;
}

/** Drop queries that hard-code a calendar year before the current year. */
export function sanitizeNewsQueries(
  queries: string[],
  asOfDate: Date = new Date()
): string[] {
  const year = asOfDate.getUTCFullYear();
  return queries
    .map((q) => q.trim())
    .filter((q) => q.length >= 3)
    .map((q) =>
      q.replace(/\b(20\d{2})\b/g, (match, y: string) => {
        const n = Number(y);
        return Number.isFinite(n) && n < year ? String(year) : match;
      })
    )
    .filter((q, i, arr) => arr.indexOf(q) === i)
    .slice(0, 4);
}

const KINDS: MarketKind[] = [
  "sports",
  "esports",
  "politics",
  "macro",
  "crypto",
  "culture",
  "other",
];

const MODES: EvidenceMode[] = ["news_catalyst", "form_and_news", "thin"];

export function parseEvidencePlanJson(raw: string): EvidencePlan {
  let parsed: Partial<EvidencePlan>;
  try {
    parsed = JSON.parse(raw) as Partial<EvidencePlan>;
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("Evidence plan response was not JSON");
    parsed = JSON.parse(match[0]) as Partial<EvidencePlan>;
  }

  const market_kind = KINDS.includes(parsed.market_kind as MarketKind)
    ? (parsed.market_kind as MarketKind)
    : "other";
  const evidence_mode = MODES.includes(parsed.evidence_mode as EvidenceMode)
    ? (parsed.evidence_mode as EvidenceMode)
    : "news_catalyst";

  const news_queries = Array.isArray(parsed.news_queries)
    ? parsed.news_queries
        .map((q) => String(q).trim())
        .filter((q) => q.length >= 3)
        .slice(0, 4)
    : [];
  const wiki_entities = Array.isArray(parsed.wiki_entities)
    ? parsed.wiki_entities
        .map((q) => String(q).trim())
        .filter((q) => q.length >= 2)
        .slice(0, 3)
    : [];
  const avoid = Array.isArray(parsed.avoid)
    ? parsed.avoid.map((q) => String(q).trim()).filter(Boolean).slice(0, 6)
    : [];

  let recency_days = Number(parsed.recency_days);
  if (!Number.isFinite(recency_days)) recency_days = 7;
  recency_days = Math.min(14, Math.max(1, Math.round(recency_days)));

  return {
    market_kind,
    evidence_mode,
    news_queries,
    wiki_entities,
    avoid,
    recency_days,
    rationale: String(parsed.rationale ?? "").slice(0, 300),
  };
}

/** Deterministic fallback when the planner LLM is unavailable. */
export function heuristicEvidencePlan(input: {
  marketHeadline: string;
  eventTitle?: string | null;
  groupItemTitle?: string | null;
  marketRules: string;
}): EvidencePlan {
  const blob = `${input.eventTitle ?? ""} ${input.marketHeadline} ${input.groupItemTitle ?? ""} ${input.marketRules}`;
  const sports =
    /\bNFL\b|\bNBA\b|football game|vs\.?\s/i.test(blob) &&
    !/\bLoL\b|esport/i.test(blob);
  const esports = /\bLoL\b|League of Legends|esport|CS2|Valorant|Dota/i.test(
    blob
  );
  const politics =
    /\belection\b|\bpresident\b|\bsenate\b|\bcongress\b|\bparliament\b|\bprime minister\b|\bvote\b|\bballot\b|\bimpeach/i.test(
      blob
    );
  const crypto =
    /\bbitcoin\b|\bBTC\b|\bETH\b|\bethereum\b|\bcrypto\b|\btoken\b|\bstablecoin\b|\bSEC\b.*\b(crypto|token)/i.test(
      blob
    );
  const macro =
    /\bFed\b|\bFOMC\b|\binterest rate\b|\binflation\b|\bCPI\b|\bGDP\b|\brecession\b|\btariff/i.test(
      blob
    );

  const event = input.eventTitle?.trim() || input.marketHeadline.trim();
  const suffix = sports || esports
    ? "preview injury"
    : politics
      ? "polls latest"
      : crypto
        ? "price regulation"
        : macro
          ? "decision outlook"
          : "news";
  const queries = [
    event,
    `${event} ${suffix}`.trim(),
    politics || crypto || macro ? `${event} breaking` : "",
  ].filter((q, i, arr) => q.length >= 3 && arr.indexOf(q) === i);

  const market_kind: MarketKind = esports
    ? "esports"
    : sports
      ? "sports"
      : politics
        ? "politics"
        : crypto
          ? "crypto"
          : macro
            ? "macro"
            : "other";

  return {
    market_kind,
    evidence_mode: sports || esports ? "form_and_news" : "news_catalyst",
    news_queries: queries.slice(0, 3),
    wiki_entities: [],
    avoid: [],
    recency_days: sports || esports ? 3 : politics || macro ? 5 : 7,
    rationale: "Heuristic plan (planner model unavailable).",
  };
}
