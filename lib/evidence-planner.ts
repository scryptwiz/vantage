import { planEvidenceWithGemini } from "@/lib/gemini";
import { isOllamaReachable, planEvidenceWithOllama } from "@/lib/ollama";
import {
  heuristicEvidencePlan,
  type EvidencePlan,
} from "@/lib/evidence-plan-prompt";

function isGeminiCapacityError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /503|429|404|high demand|not found|fetch failed|ECONNRESET|ETIMEDOUT|unavailable|quota|GEMINI_API_KEY is not set/i.test(
    message
  );
}

export async function planMarketEvidence(input: {
  marketHeadline: string;
  eventTitle?: string | null;
  groupItemTitle?: string | null;
  marketRules: string;
  category?: string | null;
  asOfDate?: string | null;
  resolutionDate?: string | null;
}): Promise<EvidencePlan & { provider: "gemini" | "ollama" | "heuristic" }> {
  const force =
    process.env.IMPACT_PROVIDER?.trim().toLowerCase() === "ollama"
      ? "ollama"
      : process.env.IMPACT_PROVIDER?.trim().toLowerCase() === "gemini"
        ? "gemini"
        : "auto";

  const fallback = () => ({
    ...heuristicEvidencePlan(input),
    provider: "heuristic" as const,
  });

  if (force === "ollama") {
    try {
      const plan = await planEvidenceWithOllama(input);
      return { ...plan, provider: "ollama" };
    } catch {
      return fallback();
    }
  }

  if (force !== "gemini") {
    try {
      const plan = await planEvidenceWithGemini(input);
      return { ...plan, provider: "gemini" };
    } catch (error) {
      if (!isGeminiCapacityError(error)) return fallback();
      const reachable = await isOllamaReachable();
      if (!reachable) return fallback();
      try {
        const plan = await planEvidenceWithOllama(input);
        return { ...plan, provider: "ollama" };
      } catch {
        return fallback();
      }
    }
  }

  try {
    const plan = await planEvidenceWithGemini(input);
    return { ...plan, provider: "gemini" };
  } catch {
    return fallback();
  }
}
