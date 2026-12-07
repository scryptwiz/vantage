import { GoogleGenerativeAI } from "@google/generative-ai";
import {
  IMPACT_BATCH_SYSTEM_INSTRUCTION,
  IMPACT_SYSTEM_INSTRUCTION,
  buildImpactBatchUserPrompt,
  buildImpactUserPrompt,
  parseImpactBatchJson,
  parseImpactJson,
  type ImpactScore,
} from "@/lib/impact-prompt";
import {
  VERDICT_SYSTEM_INSTRUCTION,
  buildVerdictUserPrompt,
  parseVerdictJson,
  type MarketVerdict,
} from "@/lib/verdict-prompt";
import {
  EVIDENCE_PLAN_SYSTEM_INSTRUCTION,
  buildEvidencePlanUserPrompt,
  parseEvidencePlanJson,
  type EvidencePlan,
} from "@/lib/evidence-plan-prompt";

export type { ImpactDirection, ImpactScore } from "@/lib/impact-prompt";

function getClient() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  return new GoogleGenerativeAI(key);
}

function impactModelId() {
  return process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash";
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const EMBED_GAP_MS = 400;
const MODEL_GAP_MS = 400;
const EMBED_TIMEOUT_MS = 8_000;
/** One shot, then a single fast fallback. A timeout must not start another model. */
const PLAN_TIMEOUT_MS = 10_000;
const IMPACT_TIMEOUT_MS = 16_000;
const VERDICT_TIMEOUT_MS = 10_000;

const RETRYABLE_GEMINI =
  /503|429|404|high demand|not found|fetch failed|ECONNRESET|ETIMEDOUT|unavailable|quota/i;
const ABORTED_GEMINI = /abort|timeout|timed out/i;

function modelLadder(): string[] {
  const preferred = impactModelId();
  // 3.6 often 503s under load — don't walk it unless it is the configured model.
  const fallback = /lite/i.test(preferred)
    ? "gemini-3.5-flash"
    : "gemini-3.5-flash-lite";
  return [preferred, fallback].filter((id, index, all) => all.indexOf(id) === index);
}

async function generateJson(opts: {
  systemInstruction: string;
  userPrompt: string;
  timeoutMs: number;
  maxOutputTokens: number;
}): Promise<string> {
  const genAI = getClient();
  const models = modelLadder();
  let lastError: unknown;

  for (let attempt = 0; attempt < models.length; attempt++) {
    const modelId = models[attempt]!;
    if (attempt > 0) await sleep(MODEL_GAP_MS);
    const attemptStarted = Date.now();
    try {
      const model = genAI.getGenerativeModel({
        model: modelId,
        systemInstruction: opts.systemInstruction,
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
          maxOutputTokens: opts.maxOutputTokens,
        },
      });
      const result = await model.generateContent(opts.userPrompt, {
        timeout: opts.timeoutMs,
      });
      return result.response.text();
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      const failedFast = Date.now() - attemptStarted < 3_000;
      // A slow failure must not start another model — that is what hits the 60s limit.
      if (
        ABORTED_GEMINI.test(message) ||
        !RETRYABLE_GEMINI.test(message) ||
        !failedFast
      ) {
        throw error;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Gemini request failed");
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  const genAI = getClient();
  const model = genAI.getGenerativeModel({ model: "gemini-embedding-001" });
  const out: number[][] = [];

  for (let i = 0; i < texts.length; i++) {
    if (i > 0) await sleep(EMBED_GAP_MS);
    const trimmed = texts[i]!.slice(0, 8000).trim() || " ";
    const result = await model.embedContent(
      {
        content: { role: "user", parts: [{ text: trimmed }] },
        outputDimensionality: 768,
      } as Parameters<typeof model.embedContent>[0],
      { timeout: EMBED_TIMEOUT_MS }
    );
    const values = result.embedding.values;
    if (!values?.length) {
      throw new Error("Gemini embedding returned empty vector");
    }
    out.push(Array.from(values));
  }

  return out;
}

export function toVectorLiteral(values: number[]): string {
  return `[${values.join(",")}]`;
}

export async function scoreNewsImpactWithGemini(input: {
  marketHeadline: string;
  marketRules: string;
  newsHeadline: string;
  newsSummary: string;
  yesLabel?: string | null;
  noLabel?: string | null;
  marketKind?: string | null;
  asOfDate?: string | null;
  newsPublishedAt?: string | null;
}): Promise<ImpactScore> {
  const text = await generateJson({
    systemInstruction: IMPACT_SYSTEM_INSTRUCTION,
    userPrompt: buildImpactUserPrompt(input),
    timeoutMs: IMPACT_TIMEOUT_MS,
    maxOutputTokens: 512,
  });
  return parseImpactJson(text);
}

export async function scoreNewsImpactsWithGemini(input: {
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
}): Promise<ImpactScore[]> {
  if (input.news.length === 0) return [];
  const text = await generateJson({
    systemInstruction: IMPACT_BATCH_SYSTEM_INSTRUCTION,
    userPrompt: buildImpactBatchUserPrompt(input),
    timeoutMs: IMPACT_TIMEOUT_MS,
    maxOutputTokens: 1600,
  });
  return parseImpactBatchJson(text, input.news.length);
}

export async function scoreMarketVerdictWithGemini(
  input: Parameters<typeof buildVerdictUserPrompt>[0]
): Promise<MarketVerdict> {
  const text = await generateJson({
    systemInstruction: VERDICT_SYSTEM_INSTRUCTION,
    userPrompt: buildVerdictUserPrompt(input),
    timeoutMs: VERDICT_TIMEOUT_MS,
    maxOutputTokens: 1100,
  });
  return parseVerdictJson(text);
}

export async function planEvidenceWithGemini(
  input: Parameters<typeof buildEvidencePlanUserPrompt>[0]
): Promise<EvidencePlan> {
  const text = await generateJson({
    systemInstruction: EVIDENCE_PLAN_SYSTEM_INSTRUCTION,
    userPrompt: buildEvidencePlanUserPrompt(input),
    timeoutMs: PLAN_TIMEOUT_MS,
    maxOutputTokens: 700,
  });
  return parseEvidencePlanJson(text);
}
