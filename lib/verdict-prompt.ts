export type VerdictStance = "lean_yes" | "lean_no" | "stay_away";

/** Desk-style breakdown shown as the "Market intelligence" table. */
export type VerdictAnalysis = {
  catalysts: string;
  market_reaction: string;
  counterthesis: string;
  resolution_risk: string;
  evidence_quality: string;
};

export type MarketVerdict = {
  stance: VerdictStance;
  confidence: number;
  summary: string;
  /** Headlines that drove the lean (empty when stay_away). */
  drivers: string[];
  analysis: VerdictAnalysis;
};

export type VerdictNewsImpact = {
  direction: string;
  confidence: number;
  reason: string;
  news_headline: string;
};

export type VerdictWikiPage = {
  title: string;
  extract: string;
};

/**
 * Domain-agnostic synthesis. Resolution rules + scored impacts are the only inputs —
 * do not encode sport/war/politics special cases here.
 */
export const VERDICT_SYSTEM_INSTRUCTION = `You are Vantage — a prediction-market trading desk analyst helping users decide.

Synthesize ONE overall stance from:
1. Scored news impacts (primary signal for lean_yes / lean_no)
2. Optional Wikipedia background (context only — never invent a lean from wiki alone)
3. Current prices (context only — do not chase the market blindly)

Knowledge cutoff:
- Do NOT settle from pretrained memory.
- Wikipedia may lag — background only.
- Stance must come from the scored impacts + written rules in this prompt.

Trading desk rules (not courtroom rules):
1. Purpose is decision aid. Prefer a directional lean when at least one impact gives a usable edge under the resolution rules — even if attribution is incomplete and confidence is moderate (~0.4+).
2. lean_yes / lean_no = "a sharp trader would tilt this way given the linked news," not "we have settlement-grade proof."
3. stay_away only when there is truly no edge: empty impacts, all noise/wait, equal conflict on both sides, or pure speculation with no rule-aligned action.
4. One solid directional headline outweighs several unrelated "unclear" items. Do not let a pile of wait-items veto a real lean.
5. Conflicting yes+no impacts of similar strength → stay_away. Otherwise take the stronger side and lower confidence.
6. Calibrate confidence honestly (soft lean ~0.4–0.55; stronger ~0.6–0.75). Never fake high certainty.
7. Wikipedia is background only — wiki alone MUST NOT produce lean_yes or lean_no. If impacts are empty or all unclear/wait → stay_away even when wiki is rich.
8. Stance enum: lean_yes | lean_no | stay_away.
9. Output MUST be a single JSON object only — no markdown.

JSON schema:
{
  "stance": "lean_yes" | "lean_no" | "stay_away",
  "confidence": number,
  "summary": string,
  "drivers": string[],
  "analysis": {
    "catalysts": string,
    "market_reaction": string,
    "counterthesis": string,
    "resolution_risk": string,
    "evidence_quality": string
  }
}

Field rules:
- confidence 0–1.
- summary: 2–3 short sentences for a trader — say the lean and the caveat. Informational, not financial advice.
- drivers: for lean_yes / lean_no, list 1–3 news headlines from the scored impacts that justify the lean. Empty array for stay_away.
- If stance is lean_yes or lean_no and drivers would be empty, use stay_away instead.
- analysis: one short sentence each (max ~20 words), grounded only in the inputs above.
  - catalysts: what upcoming or recent events could move this market.
  - market_reaction: how the current price relates to the news (priced in, lagging, overreacting). Timing alone does not prove causation.
  - counterthesis: the strongest case against your stance.
  - resolution_risk: wording, source, timing or threshold details in the rules that could surprise a trader.
  - evidence_quality: how strong, recent and direct the linked evidence is.`;

export function buildVerdictUserPrompt(input: {
  marketHeadline: string;
  marketRules: string;
  yesPrice: number | null;
  noPrice: number | null;
  impacts: VerdictNewsImpact[];
  background: VerdictWikiPage[];
  evidenceMode?: string | null;
  marketKind?: string | null;
  asOfDate?: string | null;
}): string {
  const impactsBlock =
    input.impacts.length === 0
      ? "(none — no related news linked)"
      : input.impacts
          .map(
            (i, idx) =>
              `${idx + 1}. [${i.direction}/${Math.round(i.confidence * 100)}%] ${i.news_headline}\n   ${i.reason}`
          )
          .join("\n");

  const wikiBlock =
    input.background.length === 0
      ? "(none)"
      : input.background
          .map(
            (p, idx) =>
              `${idx + 1}. ${p.title}\n   ${p.extract.slice(0, 900)}`
          )
          .join("\n\n");

  const yes =
    input.yesPrice != null && Number.isFinite(input.yesPrice)
      ? input.yesPrice.toFixed(2)
      : "n/a";
  const no =
    input.noPrice != null && Number.isFinite(input.noPrice)
      ? input.noPrice.toFixed(2)
      : "n/a";

  return `## Contract
Question: ${input.marketHeadline}
As of (UTC): ${input.asOfDate?.trim() || "n/a"}

Resolution rules (what settles the market — lean on probability shifts, not courtroom proof):
${input.marketRules.slice(0, 2500) || "(none provided)"}

Current prices: YES=${yes} NO=${no}
Planner hints (optional): kind=${input.marketKind ?? "n/a"} mode=${input.evidenceMode ?? "n/a"}

## Scored news impacts
${impactsBlock}

## Wikipedia background (context only)
${wikiBlock}

## Task
Give a trading stance. Soft directional leans beat stay_away when there is a usable edge. Ignore pretrained world knowledge.
Return JSON only.`;
}

export function parseVerdictJson(raw: string): MarketVerdict {
  let parsed: Partial<MarketVerdict>;
  try {
    parsed = JSON.parse(raw) as Partial<MarketVerdict>;
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("Verdict model response was not JSON");
    parsed = JSON.parse(match[0]) as Partial<MarketVerdict>;
  }

  const stance =
    parsed.stance === "lean_yes" ||
    parsed.stance === "lean_no" ||
    parsed.stance === "stay_away"
      ? parsed.stance
      : "stay_away";

  const confidence = Number(parsed.confidence);
  const rawDrivers = Array.isArray(
    (parsed as { drivers?: unknown }).drivers
  )
    ? ((parsed as { drivers: unknown[] }).drivers as unknown[])
    : [];
  const drivers = rawDrivers
    .map((d) => String(d ?? "").trim())
    .filter(Boolean)
    .slice(0, 3);

  let finalStance = stance;
  if (
    (finalStance === "lean_yes" || finalStance === "lean_no") &&
    drivers.length === 0
  ) {
    finalStance = "stay_away";
  }

  const rawAnalysis = (parsed as { analysis?: Partial<VerdictAnalysis> }).analysis ?? {};
  const field = (key: keyof VerdictAnalysis, fallback: string) => {
    const v = String(rawAnalysis[key] ?? "").trim().slice(0, 240);
    return v || fallback;
  };

  return {
    stance: finalStance,
    confidence: Number.isFinite(confidence)
      ? Math.min(1, Math.max(0, confidence))
      : 0,
    summary: String(parsed.summary ?? "").slice(0, 800),
    drivers: finalStance === "stay_away" ? [] : drivers,
    analysis: {
      catalysts: field("catalysts", "No specific catalyst identified in the linked news."),
      market_reaction: field("market_reaction", "Not enough data to judge how the price reacted."),
      counterthesis: field("counterthesis", "Thin evidence; the market may already price this in."),
      resolution_risk: field("resolution_risk", "Read the resolution source, time and threshold carefully."),
      evidence_quality: field("evidence_quality", "Limited linked evidence."),
    },
  };
}

function heuristicAnalysis(input: {
  impacts: VerdictNewsImpact[];
  hasBackground: boolean;
  stance: VerdictStance;
}): VerdictAnalysis {
  const n = input.impacts.length;
  const top = input.impacts
    .slice()
    .sort((a, b) => b.confidence - a.confidence)[0];
  return {
    catalysts: top
      ? `Latest linked headline: ${top.news_headline.slice(0, 120)}`
      : "No dated catalyst found in recent news.",
    market_reaction:
      "Compare the 7-day price chart with the headline timing; timing alone does not establish causation.",
    counterthesis:
      input.stance === "stay_away"
        ? "A fresh directional headline could create an edge quickly."
        : "Liquidity, reversal risk and unlinked news can move the price against this lean.",
    resolution_risk: "Check the resolution source, observation time and threshold in the rules.",
    evidence_quality:
      n === 0
        ? input.hasBackground
          ? "Background only — no direct news evidence."
          : "No linked evidence."
        : `${n} linked headline${n === 1 ? "" : "s"}; scored automatically.`,
  };
}

/** Deterministic fallback when LLM synthesis is unavailable. */
export function heuristicVerdict(input: {
  impacts: VerdictNewsImpact[];
  hasBackground: boolean;
}): MarketVerdict {
  const core = heuristicStance(input);
  return {
    ...core,
    analysis: heuristicAnalysis({ ...input, stance: core.stance }),
  };
}

function heuristicStance(input: {
  impacts: VerdictNewsImpact[];
  hasBackground: boolean;
}): Omit<MarketVerdict, "analysis"> {
  if (input.impacts.length === 0) {
    return {
      stance: "stay_away",
      confidence: input.hasBackground ? 0.4 : 0.5,
      summary: input.hasBackground
        ? "Background is available, but no news catalyst yet. Stay away until a directional headline appears."
        : "Not enough related news was found. Stay away rather than forcing a lean.",
      drivers: [],
    };
  }

  const LEAN_FLOOR = 0.4;
  const yes = input.impacts.filter(
    (i) => i.direction === "yes" && i.confidence >= LEAN_FLOOR
  );
  const no = input.impacts.filter(
    (i) => i.direction === "no" && i.confidence >= LEAN_FLOOR
  );

  const bestYes = yes.reduce((m, i) => Math.max(m, i.confidence), 0);
  const bestNo = no.reduce((m, i) => Math.max(m, i.confidence), 0);

  if (yes.length > 0 && no.length > 0 && Math.abs(bestYes - bestNo) < 0.12) {
    return {
      stance: "stay_away",
      confidence: 0.45,
      summary:
        "Related headlines pull both ways under the resolution rules. Stay away until one side dominates.",
      drivers: [],
    };
  }

  if (bestYes >= LEAN_FLOOR && bestYes >= bestNo) {
    const conf =
      yes.reduce((s, i) => s + i.confidence, 0) / Math.max(yes.length, 1);
    const drivers = yes
      .slice()
      .sort((a, b) => b.confidence - a.confidence)
      .map((i) => i.news_headline)
      .filter(Boolean)
      .slice(0, 3);
    return {
      stance: "lean_yes",
      confidence: Math.min(0.8, Math.max(0.4, conf)),
      summary: `News leans YES (${yes.length} supporting headline${yes.length === 1 ? "" : "s"}; soft edge OK). Informational only — not financial advice.`,
      drivers,
    };
  }

  if (bestNo >= LEAN_FLOOR && bestNo > bestYes) {
    const conf =
      no.reduce((s, i) => s + i.confidence, 0) / Math.max(no.length, 1);
    const drivers = no
      .slice()
      .sort((a, b) => b.confidence - a.confidence)
      .map((i) => i.news_headline)
      .filter(Boolean)
      .slice(0, 3);
    return {
      stance: "lean_no",
      confidence: Math.min(0.8, Math.max(0.4, conf)),
      summary: `News leans NO (${no.length} supporting headline${no.length === 1 ? "" : "s"}; soft edge OK). Informational only — not financial advice.`,
      drivers,
    };
  }

  return {
    stance: "stay_away",
    confidence: 0.35,
    summary:
      "Linked headlines do not yet give a usable trading edge. Stay away for now.",
    drivers: [],
  };
}
