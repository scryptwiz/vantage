import { scoreNewsImpactWithGemini } from "@/lib/gemini";
import {
  type ImpactDirection,
  type ImpactScore,
} from "@/lib/impact-prompt";
import { isOllamaReachable, scoreNewsImpactWithOllama } from "@/lib/ollama";

export type { ImpactDirection, ImpactScore };

function isGeminiCapacityError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /503|429|404|high demand|not found|fetch failed|ECONNRESET|ETIMEDOUT|unavailable|quota|GEMINI_API_KEY is not set/i.test(
    message
  );
}

/**
 * RAG impact judge: Gemini first, Ollama on 503/quota/network failures.
 */
export async function scoreNewsImpact(input: {
  marketHeadline: string;
  marketRules: string;
  newsHeadline: string;
  newsSummary: string;
  yesLabel?: string | null;
  noLabel?: string | null;
  marketKind?: string | null;
  asOfDate?: string | null;
  newsPublishedAt?: string | null;
}): Promise<ImpactScore & { provider: "gemini" | "ollama" }> {
  const force =
    process.env.IMPACT_PROVIDER?.trim().toLowerCase() === "ollama"
      ? "ollama"
      : process.env.IMPACT_PROVIDER?.trim().toLowerCase() === "gemini"
        ? "gemini"
        : "auto";

  if (force === "ollama") {
    const score = await scoreNewsImpactWithOllama(input);
    return { ...score, provider: "ollama" };
  }

  if (force !== "gemini") {
    // auto: try Gemini, then Ollama
    try {
      const score = await scoreNewsImpactWithGemini(input);
      return { ...score, provider: "gemini" };
    } catch (error) {
      if (!isGeminiCapacityError(error)) throw error;
      const reachable = await isOllamaReachable();
      if (!reachable) {
        throw new Error(
          `Gemini unavailable (${error instanceof Error ? error.message : "error"}) and Ollama is not reachable at OLLAMA_BASE_URL. Start Ollama or retry Gemini later.`
        );
      }
      const score = await scoreNewsImpactWithOllama(input);
      return { ...score, provider: "ollama" };
    }
  }

  const score = await scoreNewsImpactWithGemini(input);
  return { ...score, provider: "gemini" };
}
