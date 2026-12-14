/**
 * Authenticated Kash REST client (api.kash.bot).
 * Used for market creation (markets:write). Browse still uses the public embed API.
 * https://docs.kash.bot/developer-docs/rest-api/create-a-market
 */

import { randomUUID } from "node:crypto";

const API_VERSION = "2026-08-19";

export function kashApiKey(): string | null {
  const key = process.env.KASH_API_KEY?.trim();
  return key || null;
}

/** Live keys → production; test keys → staging. Explicit KASH_API_BASE wins. */
export function kashApiBase(): string {
  const explicit = process.env.KASH_API_BASE?.trim().replace(/\/$/, "");
  if (explicit) return explicit;
  const key = kashApiKey() ?? "";
  if (key.startsWith("kash_test_")) return "https://api-staging.kash.bot/v1";
  return "https://api.kash.bot/v1";
}

export function kashConfigured(): boolean {
  return Boolean(kashApiKey());
}

type KashErrorBody = {
  detail?: string;
  title?: string;
  code?: string;
  message?: string;
};

async function kashFetch<T>(
  path: string,
  init?: RequestInit & { idempotencyKey?: string }
): Promise<{ ok: true; status: number; data: T } | { ok: false; status: number; error: string; code?: string }> {
  const key = kashApiKey();
  if (!key) return { ok: false, status: 503, error: "KASH_API_KEY is not configured" };

  const headers = new Headers(init?.headers);
  headers.set("X-API-Key", key);
  headers.set("X-Kash-Api-Version", API_VERSION);
  headers.set("Accept", "application/json");
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (init?.idempotencyKey) {
    headers.set("Idempotency-Key", init.idempotencyKey);
  }

  try {
    const res = await fetch(`${kashApiBase()}${path}`, {
      ...init,
      headers,
      cache: "no-store",
    });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    if (!res.ok) {
      const err = (json ?? {}) as KashErrorBody;
      const error =
        err.detail?.trim() ||
        err.message?.trim() ||
        err.title?.trim() ||
        text.slice(0, 200) ||
        `Kash HTTP ${res.status}`;
      return { ok: false, status: res.status, error, code: err.code };
    }
    return { ok: true, status: res.status, data: json as T };
  } catch (e) {
    return {
      ok: false,
      status: 502,
      error: e instanceof Error ? e.message : "Kash request failed",
    };
  }
}

type ConversationState = {
  id: string;
  status: string;
  readyToPublish?: boolean;
  marketRequestId?: string | null;
  latestMessage?: { id: string; status: string } | null;
};

type QuoteData = {
  requestId: string;
  status: string;
  seedAtomic?: string;
  sponsorship?: {
    sponsoredAtomic?: string;
    youPayAtomic?: string;
  } | null;
  affordability?: { affordable?: boolean | null } | null;
  blockers?: Array<{ field: string; message: string; retryable?: boolean }>;
  submittable?: boolean;
};

function unwrapData<T extends Record<string, unknown>>(
  body: { data?: T; conversation?: T; quote?: T; message?: T; submission?: T } | T
): T {
  if (body && typeof body === "object") {
    const b = body as {
      data?: T;
      conversation?: T;
      quote?: T;
      message?: T;
      submission?: T;
    };
    return b.data ?? b.conversation ?? b.quote ?? b.message ?? b.submission ?? (body as T);
  }
  return body as T;
}

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

function onlyRetryableBlockers(quote: QuoteData): boolean {
  const blockers = quote.blockers ?? [];
  if (blockers.length === 0) return false;
  return blockers.every(
    (b) =>
      b.retryable === true ||
      b.field === "cover" ||
      /cover image|generated automatically/i.test(b.message || "")
  );
}

async function waitForSubmittableQuote(
  requestId: string,
  opts?: { timeoutMs?: number; intervalMs?: number }
): Promise<
  | { ok: true; quote: QuoteData }
  | { ok: false; error: string; blockers?: string[]; quote?: QuoteData }
> {
  const timeoutMs = opts?.timeoutMs ?? 90_000;
  const intervalMs = opts?.intervalMs ?? 5_000;
  const started = Date.now();
  let last: QuoteData | null = null;

  while (Date.now() - started < timeoutMs) {
    const quoteRes = await kashFetch<{ data?: QuoteData; quote?: QuoteData }>(
      `/market-requests/${requestId}/quote`
    );
    if (!quoteRes.ok) {
      return { ok: false, error: quoteRes.error };
    }
    const quote = unwrapData(quoteRes.data);
    last = quote;
    if (quote.submittable) {
      return { ok: true, quote };
    }
    if (!onlyRetryableBlockers(quote)) {
      break;
    }
    await sleep(intervalMs);
  }

  const raw = last?.blockers ?? [];
  const blockers = raw.map((b) => b.message || b.field);
  const coverPending = raw.some(
    (b) =>
      b.field === "cover" || /cover image|generated automatically/i.test(b.message || "")
  );
  return {
    ok: false,
    error: coverPending
      ? "Kash is still generating the cover image. Wait about a minute and try Continue to Kash again, or upload a cover in the Kash staging app."
      : blockers[0] ??
        "Kash quote is not submittable yet (balance, wallet, or draft blockers).",
    blockers,
    quote: last ?? undefined,
  };
}

async function waitUntilIdle(
  conversationId: string,
  messageId: string,
  opts?: { timeoutMs?: number; intervalMs?: number }
): Promise<
  | { ok: true; state: ConversationState }
  | { ok: false; error: string }
> {
  // Kash assistant often takes 2–3+ minutes after the interim “working on that” reply.
  const timeoutMs = opts?.timeoutMs ?? 210_000;
  const intervalMs = opts?.intervalMs ?? 4_000;
  const started = Date.now();

  while (Date.now() - started < timeoutMs) {
    const res = await kashFetch<{ data?: ConversationState; conversation?: ConversationState }>(
      `/market-conversations/${conversationId}`
    );
    if (!res.ok) return { ok: false, error: res.error };
    const state = unwrapData(res.data);
    const latest = state.latestMessage;
    if (latest?.id === messageId && latest.status === "failed") {
      return { ok: false, error: "Kash could not deliver the create message — try again" };
    }
    if (state.status === "idle") {
      return { ok: true, state };
    }
    await sleep(intervalMs);
  }
  return { ok: false, error: "Timed out waiting for Kash market assistant" };
}

function buildCreatePrompt(input: {
  question: string;
  resolutionNotes?: string | null;
  endAt?: string | null;
}): string {
  const lines = [
    "Please create a Yes/No prediction market with these details.",
    `Question: ${input.question.trim()}`,
  ];
  if (input.resolutionNotes?.trim()) {
    lines.push(`Resolution criteria: ${input.resolutionNotes.trim()}`);
  }
  if (input.endAt) {
    const day = new Date(input.endAt).toISOString().slice(0, 10);
    lines.push(`Deadline: ${day} 23:59 UTC`);
  }
  lines.push("Outcomes: Yes and No.");
  lines.push("Draft the market and make it ready to publish.");
  return lines.join("\n").slice(0, 2000);
}

export type KashCreateResult =
  | {
      ok: true;
      conversationId: string;
      requestId: string;
      status: "submitted" | "draft";
      youPayAtomic: string | null;
      marketId: string | null;
      message: string;
    }
  | {
      ok: false;
      error: string;
      conversationId?: string;
      blockers?: string[];
    };

/**
 * One-shot create: conversation → draft → quote → submit (kash_only).
 * Costs the key owner's USDC when review later creates the market on Solana.
 */
export async function createKashMarketRequest(input: {
  question: string;
  resolutionNotes?: string | null;
  endAt?: string | null;
  /** When false, stop after a ready draft + quote (no submit). Default true. */
  submit?: boolean;
}): Promise<KashCreateResult> {
  if (!kashConfigured()) {
    return { ok: false, error: "KASH_API_KEY is not configured" };
  }

  const start = await kashFetch<{ data?: { id: string }; conversation?: { id: string } }>(
    "/market-conversations",
    { method: "POST", body: "{}", idempotencyKey: randomUUID() }
  );
  if (!start.ok) {
    return { ok: false, error: start.error };
  }
  const conversationId = unwrapData(start.data).id?.toLowerCase();
  if (!conversationId) {
    return { ok: false, error: "Kash did not return a conversation id" };
  }

  const content = buildCreatePrompt(input);
  const send = await kashFetch<{ data?: { id: string }; message?: { id: string } }>(
    `/market-conversations/${conversationId}/messages`,
    {
      method: "POST",
      body: JSON.stringify({
        content,
        timezone: "UTC",
        declaredAction: "create_market",
      }),
      idempotencyKey: randomUUID(),
    }
  );
  if (!send.ok) {
    return { ok: false, error: send.error, conversationId };
  }
  const messageId = unwrapData(send.data).id;
  if (!messageId) {
    return { ok: false, error: "Kash did not accept the create message", conversationId };
  }

  let idle = await waitUntilIdle(conversationId, messageId);
  if (!idle.ok) return { ok: false, error: idle.error, conversationId };

  // If the assistant needs one more nudge, send a short create_market follow-up.
  if (!idle.state.readyToPublish) {
    const follow = await kashFetch<{ data?: { id: string }; message?: { id: string } }>(
      `/market-conversations/${conversationId}/messages`,
      {
        method: "POST",
        body: JSON.stringify({
          content:
            "Please finalize this as a Yes/No market with the resolution criteria and deadline above, and mark it ready to publish.",
          timezone: "UTC",
          declaredAction: "create_market",
        }),
        idempotencyKey: randomUUID(),
      }
    );
    if (follow.ok) {
      const followId = unwrapData(follow.data).id;
      if (followId) {
        idle = await waitUntilIdle(conversationId, followId);
        if (!idle.ok) return { ok: false, error: idle.error, conversationId };
      }
    }
  }

  let requestId = idle.state.marketRequestId?.toLowerCase() ?? null;
  if (!requestId && idle.state.readyToPublish) {
    await sleep(1500);
    const again = await kashFetch<{ data?: ConversationState; conversation?: ConversationState }>(
      `/market-conversations/${conversationId}`
    );
    if (again.ok) {
      requestId = unwrapData(again.data).marketRequestId?.toLowerCase() ?? null;
    }
  }

  if (!requestId) {
    return {
      ok: false,
      error:
        "Kash assistant did not finish a publishable draft. Open the conversation in the Kash app or refine the question/resolution.",
      conversationId,
    };
  }

  const quoted = await waitForSubmittableQuote(requestId, {
    // Cover images are generated async — docs say retry until clear.
    timeoutMs: 90_000,
    intervalMs: 5_000,
  });
  if (!quoted.ok) {
    return {
      ok: false,
      error: quoted.error,
      conversationId,
      blockers: quoted.blockers,
    };
  }
  const quote = quoted.quote;
  const youPay = quote.sponsorship?.youPayAtomic ?? null;

  if (input.submit === false) {
    return {
      ok: true,
      conversationId,
      requestId,
      status: "draft",
      youPayAtomic: youPay,
      marketId: null,
      message: "Kash draft ready — submit when you confirm the fee.",
    };
  }

  if (!quote.submittable) {
    const blockers = (quote.blockers ?? []).map((b) => b.message || b.field);
    const feeBlock = (quote.blockers ?? []).find((b) => b.field === "fee");
    const coverBlock = (quote.blockers ?? []).find((b) => b.field === "cover");
    const onStaging =
      kashApiBase().includes("staging") ||
      (kashApiKey() ?? "").startsWith("kash_test_");
    return {
      ok: false,
      error: feeBlock
        ? onStaging
          ? "Kash staging still needs ~20 test USDC on the account that owns this API key (your first create used a free sponsorship). Open https://staging.kash.bot/portfolio to check balance, or ask Kash/ZeroID to top up staging test USDC — public Solana faucets will not work."
          : feeBlock.message ||
            "Kash create needs ~20 USDC in your Kash account balance. Fund it in the Kash app, then try again."
        : coverBlock
          ? "Kash is still generating the cover image. Wait a minute and try Continue to Kash again, or upload a cover in the Kash app."
          : blockers[0] ??
            "Kash quote is not submittable yet (balance, wallet, or draft blockers).",
      conversationId,
      blockers,
    };
  }

  const submitRes = await kashFetch<{
    data?: { requestId?: string; status?: string };
    submission?: { requestId?: string; status?: string };
  }>(`/market-requests/${requestId}/submit`, {
    method: "POST",
    body: JSON.stringify({
      expectedSponsoredAtomic: quote.sponsorship?.sponsoredAtomic ?? "0",
      expectedYouPayAtomic: quote.sponsorship?.youPayAtomic ?? "0",
      launch: "kash_only",
    }),
    idempotencyKey: `${requestId}:submit:1`,
  });
  if (!submitRes.ok) {
    return { ok: false, error: submitRes.error, conversationId, blockers: [submitRes.error] };
  }

  // After submit, try to read a live market id if review already attached one.
  let marketId: string | null = null;
  const req = await kashFetch<{
    data?: { marketId?: string | null; id?: string; status?: string };
  }>(`/market-requests/${requestId}`);
  if (req.ok) {
    const body = unwrapData(req.data) as { marketId?: string | null };
    marketId = body.marketId?.toLowerCase() ?? null;
  }

  const payUsdc =
    youPay && Number.isFinite(Number(youPay))
      ? (Number(youPay) / 1_000_000).toFixed(2)
      : null;

  return {
    ok: true,
    conversationId,
    requestId,
    status: "submitted",
    youPayAtomic: youPay,
    marketId,
    message: marketId
      ? "Live on Kash."
      : payUsdc && payUsdc !== "0.00"
        ? `Submitted to Kash for review (est. ${payUsdc} USDC when approved).`
        : "Submitted to Kash for review.",
  };
}
