import { GoogleGenerativeAI } from "@google/generative-ai";
import {
  IMPACT_SYSTEM_INSTRUCTION,
  buildImpactUserPrompt,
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
const IMPACT_GAP_MS = 1200;

export async function embedTexts(texts: string[]): Promise<number[][]> {
  const genAI = getClient();
  const model = genAI.getGenerativeModel({ model: "gemini-embedding-001" });
  const out: number[][] = [];

  for (let i = 0; i < texts.length; i++) {
    if (i > 0) await sleep(EMBED_GAP_MS);
    const trimmed = texts[i]!.slice(0, 8000).trim() || " ";
    const result = await model.embedContent({
      content: { role: "user", parts: [{ text: trimmed }] },
      outputDimensionality: 768,
    } as Parameters<typeof model.embedContent>[0]);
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
  const genAI = getClient();
  const preferred = impactModelId();
  const models = [
    preferred,
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
  ].filter((id, i, arr) => arr.indexOf(id) === i);

  const userPrompt = buildImpactUserPrompt(input);
  let lastError: unknown;

  for (let attempt = 0; attempt < models.length; attempt++) {
    const modelId = models[attempt]!;
    if (attempt > 0) await sleep(IMPACT_GAP_MS);
    try {
      const model = genAI.getGenerativeModel({
        model: modelId,
        systemInstruction: IMPACT_SYSTEM_INSTRUCTION,
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      });
      const result = await model.generateContent(userPrompt);
      return parseImpactJson(result.response.text());
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      if (
        !/503|429|404|high demand|not found|fetch failed|ECONNRESET|ETIMEDOUT|unavailable|quota/i.test(
          message
        )
      ) {
        throw error;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Gemini impact scoring failed");
}

export async function scoreMarketVerdictWithGemini(
  input: Parameters<typeof buildVerdictUserPrompt>[0]
): Promise<MarketVerdict> {
  const genAI = getClient();
  const preferred = impactModelId();
  const models = [
    preferred,
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
  ].filter((id, i, arr) => arr.indexOf(id) === i);

  const userPrompt = buildVerdictUserPrompt(input);
  let lastError: unknown;

  for (let attempt = 0; attempt < models.length; attempt++) {
    const modelId = models[attempt]!;
    if (attempt > 0) await sleep(IMPACT_GAP_MS);
    try {
      const model = genAI.getGenerativeModel({
        model: modelId,
        systemInstruction: VERDICT_SYSTEM_INSTRUCTION,
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      });
      const result = await model.generateContent(userPrompt);
      return parseVerdictJson(result.response.text());
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      if (
        !/503|429|404|high demand|not found|fetch failed|ECONNRESET|ETIMEDOUT|unavailable|quota/i.test(
          message
        )
      ) {
        throw error;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Gemini verdict scoring failed");
}

export async function planEvidenceWithGemini(
  input: Parameters<typeof buildEvidencePlanUserPrompt>[0]
): Promise<EvidencePlan> {
  const genAI = getClient();
  const preferred = impactModelId();
  const models = [
    preferred,
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
  ].filter((id, i, arr) => arr.indexOf(id) === i);

  const userPrompt = buildEvidencePlanUserPrompt(input);
  let lastError: unknown;

  for (let attempt = 0; attempt < models.length; attempt++) {
    const modelId = models[attempt]!;
    if (attempt > 0) await sleep(IMPACT_GAP_MS);
    try {
      const model = genAI.getGenerativeModel({
        model: modelId,
        systemInstruction: EVIDENCE_PLAN_SYSTEM_INSTRUCTION,
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
      });
      const result = await model.generateContent(userPrompt);
      return parseEvidencePlanJson(result.response.text());
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      if (
        !/503|429|404|high demand|not found|fetch failed|ECONNRESET|ETIMEDOUT|unavailable|quota/i.test(
          message
        )
      ) {
        throw error;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Gemini evidence planning failed");
}
