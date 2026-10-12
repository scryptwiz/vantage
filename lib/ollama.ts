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

function ollamaBaseUrl() {
  return (
    process.env.OLLAMA_BASE_URL?.replace(/\/$/, "") || "http://127.0.0.1:11434"
  );
}

function ollamaModel() {
  return process.env.OLLAMA_MODEL?.trim() || "llama3.2";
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
  const res = await fetch(`${ollamaBaseUrl()}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: ollamaModel(),
      stream: false,
      format: "json",
      options: {
        temperature: 0.2,
      },
      messages: [
        { role: "system", content: IMPACT_SYSTEM_INSTRUCTION },
        { role: "user", content: buildImpactUserPrompt(input) },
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
  return parseImpactJson(content);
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
  const res = await fetch(`${ollamaBaseUrl()}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: ollamaModel(),
      stream: false,
      format: "json",
      options: {
        temperature: 0.2,
      },
      messages: [
        { role: "system", content: VERDICT_SYSTEM_INSTRUCTION },
        { role: "user", content: buildVerdictUserPrompt(input) },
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
  return parseVerdictJson(content);
}

export async function planEvidenceWithOllama(
  input: Parameters<typeof buildEvidencePlanUserPrompt>[0]
): Promise<EvidencePlan> {
  const res = await fetch(`${ollamaBaseUrl()}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: ollamaModel(),
      stream: false,
      format: "json",
      options: {
        temperature: 0.2,
      },
      messages: [
        { role: "system", content: EVIDENCE_PLAN_SYSTEM_INSTRUCTION },
        { role: "user", content: buildEvidencePlanUserPrompt(input) },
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
  return parseEvidencePlanJson(content);
}
