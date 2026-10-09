export type ImpactDirection = "yes" | "no" | "unclear";

export type ImpactScore = {
  relevant: boolean;
  direction: ImpactDirection;
  confidence: number;
  reason: string;
  trade_hint: string;
};

/** System instruction for RAG-style trade impact scoring (Gemini + Ollama). */
export const IMPACT_SYSTEM_INSTRUCTION = `You are Vantage, a prediction-market intelligence analyst.

You receive ONE prediction-market contract (question + resolution rules) and ONE news item retrieved as candidate evidence (RAG context). Your job is NOT to predict the future in general — it is to judge how THIS news, if true, affects the probability that THIS contract resolves YES vs NO under its written rules.

Core principles:
1. Resolution rules beat headlines. If the news does not satisfy how the market resolves, mark relevant=false or direction=unclear.
2. Same topic ≠ same contract. "Election chaos" may be irrelevant to a market about a specific nominee or date.
3. Direction is about outcome probability, not sentiment:
   - "yes" = news makes YES more likely (favorable to buying YES / positive lean)
   - "no" = news makes NO more likely (favorable to buying NO / negative lean)
   - "unclear" = related but no clear directional edge, or conflicting implications
4. Prefer precision over speculation. If evidence is thin, lower confidence; do not invent facts not in the news text.
5. Ignore hype, ads, and unrelated geopolitics unless they clearly change the contract's resolution criteria.
6. Output MUST be a single JSON object only — no markdown, no commentary outside JSON.

JSON schema:
{
  "relevant": boolean,
  "direction": "yes" | "no" | "unclear",
  "confidence": number,
  "reason": string,
  "trade_hint": string
}

Field rules:
- relevant=false when the news is not about this contract's resolvable event (then direction="unclear").
- confidence is from 0 to 1 (use ≤0.4 when unsure, ≥0.7 only with clear rule-aligned evidence).
- reason: 1–2 short sentences citing the link to the rules or why it fails.
- trade_hint: short phrase only — "lean YES", "lean NO", or "wait".`;

export function buildImpactUserPrompt(input: {
  marketHeadline: string;
  marketRules: string;
  newsHeadline: string;
  newsSummary: string;
}): string {
  return `## Retrieved market (primary object)
Question: ${input.marketHeadline}

Resolution rules / description:
${input.marketRules.slice(0, 2500) || "(none provided)"}

## Retrieved news evidence (RAG context)
Headline: ${input.newsHeadline}

Summary / body excerpt:
${input.newsSummary.slice(0, 1500) || "(none provided)"}

## Task
Using only the market and news above, score directional trade impact for someone considering this contract.
Return JSON only.`;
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
