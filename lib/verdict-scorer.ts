import { scoreMarketVerdictWithGemini } from "@/lib/gemini";
import { isOllamaReachable, scoreMarketVerdictWithOllama } from "@/lib/ollama";
import {
  heuristicVerdict,
  type MarketVerdict,
  type VerdictNewsImpact,
  type VerdictWikiPage,
} from "@/lib/verdict-prompt";

function isGeminiCapacityError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /503|429|404|high demand|not found|fetch failed|ECONNRESET|ETIMEDOUT|unavailable|quota|GEMINI_API_KEY is not set/i.test(
    message
  );
}

/**
 * Market-level stance: Gemini first, Ollama on capacity errors, heuristic last.
 */
export async function scoreMarketVerdict(input: {
  marketHeadline: string;
  marketRules: string;
  yesPrice: number | null;
  noPrice: number | null;
  impacts: VerdictNewsImpact[];
  background: VerdictWikiPage[];
  evidenceMode?: string | null;
  marketKind?: string | null;
  asOfDate?: string | null;
}): Promise<MarketVerdict & { provider: "gemini" | "ollama" | "heuristic" }> {
  const force =
    process.env.IMPACT_PROVIDER?.trim().toLowerCase() === "ollama"
      ? "ollama"
      : process.env.IMPACT_PROVIDER?.trim().toLowerCase() === "gemini"
        ? "gemini"
        : "auto";

  const fallback = () => ({
    ...heuristicVerdict({
      impacts: input.impacts,
      hasBackground: input.background.length > 0,
    }),
    provider: "heuristic" as const,
  });

  if (force === "ollama") {
    try {
      const score = await scoreMarketVerdictWithOllama(input);
      return { ...score, provider: "ollama" };
    } catch {
      return fallback();
    }
  }

  if (force !== "gemini") {
    try {
      const score = await scoreMarketVerdictWithGemini(input);
      return { ...score, provider: "gemini" };
    } catch (error) {
      if (!isGeminiCapacityError(error)) {
        return fallback();
      }
      const reachable = await isOllamaReachable();
      if (!reachable) return fallback();
      try {
        const score = await scoreMarketVerdictWithOllama(input);
        return { ...score, provider: "ollama" };
      } catch {
        return fallback();
      }
    }
  }

  try {
    const score = await scoreMarketVerdictWithGemini(input);
    return { ...score, provider: "gemini" };
  } catch {
    return fallback();
  }
}
