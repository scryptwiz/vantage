import {
  scoreNewsImpactsWithGemini,
  scoreNewsImpactWithGemini,
} from "@/lib/gemini";
import {
  applyThinBodyConfidenceCap,
  heuristicImpactScore,
  type ImpactDirection,
  type ImpactScore,
} from "@/lib/impact-prompt";
import {
  isOllamaReachable,
  scoreNewsImpactsWithOllama,
  scoreNewsImpactWithOllama,
} from "@/lib/ollama";

export type { ImpactDirection, ImpactScore };

function isGeminiCapacityError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /503|429|404|high demand|not found|fetch failed|ECONNRESET|ETIMEDOUT|unavailable|quota|GEMINI_API_KEY is not set/i.test(
    message
  );
}

/**
 * RAG impact judge: Gemini first, Ollama on capacity errors, heuristic last.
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
}): Promise<ImpactScore & { provider: "gemini" | "ollama" | "heuristic" }> {
  const force =
    process.env.IMPACT_PROVIDER?.trim().toLowerCase() === "ollama"
      ? "ollama"
      : process.env.IMPACT_PROVIDER?.trim().toLowerCase() === "gemini"
        ? "gemini"
        : "auto";

  const wrap = (
    score: ImpactScore,
    provider: "gemini" | "ollama" | "heuristic"
  ) => ({
    ...applyThinBodyConfidenceCap(
      score,
      input.newsHeadline,
      input.newsSummary
    ),
    provider,
  });

  const heuristic = () =>
    wrap(
      heuristicImpactScore({
        marketHeadline: input.marketHeadline,
        marketRules: input.marketRules,
        newsHeadline: input.newsHeadline,
        newsSummary: input.newsSummary,
      }),
      "heuristic"
    );

  if (force === "ollama") {
    try {
      const score = await scoreNewsImpactWithOllama(input);
      return wrap(score, "ollama");
    } catch {
      return heuristic();
    }
  }

  if (force !== "gemini") {
    try {
      const score = await scoreNewsImpactWithGemini(input);
      return wrap(score, "gemini");
    } catch (error) {
      if (!isGeminiCapacityError(error)) return heuristic();
      const reachable = await isOllamaReachable();
      if (!reachable) return heuristic();
      try {
        const score = await scoreNewsImpactWithOllama(input);
        return wrap(score, "ollama");
      } catch {
        return heuristic();
      }
    }
  }

  try {
    const score = await scoreNewsImpactWithGemini(input);
    return wrap(score, "gemini");
  } catch {
    return heuristic();
  }
}

type NewsImpactItem = {
  headline: string;
  summary: string;
  publishedAt?: string | null;
};

/**
 * Score every candidate headline in one model call.
 * Separate calls were blowing the analyze function deadline.
 */
export async function scoreNewsImpacts(input: {
  marketHeadline: string;
  marketRules: string;
  yesLabel?: string | null;
  noLabel?: string | null;
  marketKind?: string | null;
  asOfDate?: string | null;
  news: NewsImpactItem[];
}): Promise<Array<ImpactScore & { provider: "gemini" | "ollama" | "heuristic" }>> {
  if (input.news.length === 0) return [];

  const force =
    process.env.IMPACT_PROVIDER?.trim().toLowerCase() === "ollama"
      ? "ollama"
      : process.env.IMPACT_PROVIDER?.trim().toLowerCase() === "gemini"
        ? "gemini"
        : "auto";

  const finish = (
    scores: ImpactScore[],
    provider: "gemini" | "ollama" | "heuristic"
  ) =>
    scores.map((score, index) => {
      const news = input.news[index]!;
      return {
        ...applyThinBodyConfidenceCap(score, news.headline, news.summary),
        provider,
      };
    });

  const heuristic = () =>
    finish(
      input.news.map((news) =>
        heuristicImpactScore({
          marketHeadline: input.marketHeadline,
          marketRules: input.marketRules,
          newsHeadline: news.headline,
          newsSummary: news.summary,
        })
      ),
      "heuristic"
    );

  if (force === "ollama") {
    try {
      return finish(await scoreNewsImpactsWithOllama(input), "ollama");
    } catch {
      return heuristic();
    }
  }

  if (force !== "gemini") {
    try {
      return finish(await scoreNewsImpactsWithGemini(input), "gemini");
    } catch (error) {
      if (!isGeminiCapacityError(error)) return heuristic();
      const reachable = await isOllamaReachable();
      if (!reachable) return heuristic();
      try {
        return finish(await scoreNewsImpactsWithOllama(input), "ollama");
      } catch {
        return heuristic();
      }
    }
  }

  try {
    return finish(await scoreNewsImpactsWithGemini(input), "gemini");
  } catch {
    return heuristic();
  }
}
