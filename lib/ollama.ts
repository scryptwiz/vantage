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

function ollamaBaseUrl() {
  return (
    process.env.OLLAMA_BASE_URL?.replace(/\/$/, "") || "http://127.0.0.1:11434"
  );
}

function ollamaModel() {
  return process.env.OLLAMA_MODEL?.trim() || "llama3.2";
}

const OLLAMA_TIMEOUT_MS = 16_000;

async function ollamaChat(system: string, user: string): Promise<string> {
  const res = await fetch(`${ollamaBaseUrl()}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(OLLAMA_TIMEOUT_MS),
    body: JSON.stringify({
      model: ollamaModel(),
      stream: false,
      format: "json",
      options: {
        temperature: 0.2,
      },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `Ollama error ${res.status}: ${body.slice(0, 200) || res.statusText}`
    );
  }

  const data = (await res.json()) as {
    message?: { content?: string };
    error?: string;
  };
  if (data.error) throw new Error(`Ollama error: ${data.error}`);
  const content = data.message?.content;
  if (!content) throw new Error("Ollama returned empty content");
  return content;
}

export async function scoreNewsImpactWithOllama(input: {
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
  const content = await ollamaChat(
    IMPACT_SYSTEM_INSTRUCTION,
    buildImpactUserPrompt(input)
  );
  return parseImpactJson(content);
}

export async function scoreNewsImpactsWithOllama(input: {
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
  const content = await ollamaChat(
    IMPACT_BATCH_SYSTEM_INSTRUCTION,
    buildImpactBatchUserPrompt(input)
  );
  return parseImpactBatchJson(content, input.news.length);
}

export async function isOllamaReachable(): Promise<boolean> {
  try {
    const res = await fetch(`${ollamaBaseUrl()}/api/tags`, {
      method: "GET",
      signal: AbortSignal.timeout(2000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function scoreMarketVerdictWithOllama(
  input: Parameters<typeof buildVerdictUserPrompt>[0]
): Promise<MarketVerdict> {
  const content = await ollamaChat(
    VERDICT_SYSTEM_INSTRUCTION,
    buildVerdictUserPrompt(input)
  );
  return parseVerdictJson(content);
}

export async function planEvidenceWithOllama(
  input: Parameters<typeof buildEvidencePlanUserPrompt>[0]
): Promise<EvidencePlan> {
  const content = await ollamaChat(
    EVIDENCE_PLAN_SYSTEM_INSTRUCTION,
    buildEvidencePlanUserPrompt(input)
  );
  return parseEvidencePlanJson(content);
}
