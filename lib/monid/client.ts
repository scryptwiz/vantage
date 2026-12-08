/**
 * Thin Monid HTTP client — one key for many data tools.
 * @see https://monid.ai/docs/api/overview
 */

const MONID_BASE = "https://api.monid.ai";

export type MonidRunResult = {
  runId?: string;
  status?: string;
  output?: unknown;
  providerResponse?: { httpStatus?: number; error?: unknown };
  error?: string;
};

function monidKey(): string | null {
  return process.env.MONID_API_KEY?.trim() || null;
}

export function hasMonidKey(): boolean {
  return Boolean(monidKey());
}

/** Sync (or immediately completed) Monid run. Throws on hard failure. */
export async function monidRun(
  provider: string,
  endpoint: string,
  input: Record<string, unknown> = {}
): Promise<MonidRunResult> {
  const key = monidKey();
  if (!key) {
    return { error: "MONID_API_KEY is not set", status: "BLOCKED" };
  }

  const res = await fetch(`${MONID_BASE}/v1/run`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ provider, endpoint, input }),
    signal: AbortSignal.timeout(45_000),
  });

  const data = (await res.json().catch(() => ({}))) as MonidRunResult & {
    reason?: string;
    message?: string;
  };

  if (res.status === 202 && data.runId) {
    return pollMonidRun(key, data.runId);
  }

  if (!res.ok && !data.status) {
    return {
      error: data.message ?? data.reason ?? `Monid HTTP ${res.status}`,
      status: "FAILED",
      providerResponse: data.providerResponse,
    };
  }

  return data;
}

async function pollMonidRun(key: string, runId: string): Promise<MonidRunResult> {
  const terminal = new Set(["COMPLETED", "FAILED", "BLOCKED", "STOPPED", "TIMED_OUT"]);
  for (let i = 0; i < 24; i++) {
    await new Promise((r) => setTimeout(r, 2_000));
    const res = await fetch(`${MONID_BASE}/v1/runs/${runId}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
    const data = (await res.json().catch(() => ({}))) as MonidRunResult;
    if (data.status && terminal.has(data.status)) return data;
  }
  return { runId, status: "TIMED_OUT", error: "Monid run timed out" };
}
