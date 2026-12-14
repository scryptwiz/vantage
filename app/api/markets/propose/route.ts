import { PublicKey } from "@solana/web3.js";
import { NextResponse } from "next/server";
import { mapAnchorError } from "@pm-amm/sdk";
import {
  createKashMarketRequest,
  kashConfigured,
} from "@/lib/adapters/kash-api";
import { kashMarketUrl, kashRequestUrl } from "@/lib/adapters/kash";
import { parseMarketEndMs } from "@/lib/format-market-time";
import { signingPmAmm } from "@/lib/pm-amm/client";
import {
  createProposedMarket,
  listProposedMarketsForWallet,
  markProposedLaunched,
  type TargetVenue,
} from "@/lib/proposed-markets";
import { getAuthority } from "@/lib/solana/authority";
import { bootstrapDepositUsdc } from "@/lib/solana/bootstrap-deposit";
import { explorerTxUrl } from "@/lib/solana/connection";
import { requireWalletProof } from "@/lib/solana/wallet-proof";

export const runtime = "nodejs";
export const maxDuration = 300;

const VENUES = new Set<TargetVenue>([
  "unspecified",
  "polymarket",
  "jupiter",
  "predict",
  "kash",
  "world",
]);

/** Polymarket / Jupiter have no public create-market API. */
const NO_CREATE_API = new Set<TargetVenue>(["polymarket", "jupiter"]);
/** Planned venues — draft only until rails exist. */
const STAGE_ONLY = new Set<TargetVenue>(["world", "unspecified"]);

const MIN_DURATION_SECS = 301;
const DEFAULT_DURATION_SECS = 7 * 24 * 3600;
const MAX_DURATION_SECS = 365 * 24 * 3600;

function truncateBytes(text: string, max: number): string {
  const enc = new TextEncoder();
  if (enc.encode(text).length <= max) return text;
  let out = text;
  while (enc.encode(`${out}…`).length > max) out = out.slice(0, -1);
  return `${out.trimEnd()}…`;
}

function durationFromEnd(endAt: string | null | undefined): number {
  const endMs = parseMarketEndMs(endAt);
  if (endMs == null) return DEFAULT_DURATION_SECS;
  const remaining = Math.floor((endMs - Date.now()) / 1000);
  if (remaining < MIN_DURATION_SECS) return DEFAULT_DURATION_SECS;
  return Math.min(MAX_DURATION_SECS, remaining);
}

function parseWallet(raw: unknown): string | null {
  try {
    return new PublicKey(String(raw ?? "").trim()).toBase58();
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const proof = requireWalletProof(request);
  if (!proof.ok) {
    return NextResponse.json({ ok: false, error: proof.error }, { status: proof.status });
  }
  const rows = await listProposedMarketsForWallet(proof.wallet);
  return NextResponse.json({ ok: true, markets: rows });
}

export async function POST(request: Request) {
  const proof = requireWalletProof(request);
  if (!proof.ok) {
    return NextResponse.json({ ok: false, error: proof.error }, { status: proof.status });
  }

  let body: {
    question?: string;
    resolutionNotes?: string | null;
    sourceNewsId?: string | null;
    sourceHeadline?: string | null;
    sourceUrl?: string | null;
    sourcePlatform?: string | null;
    targetVenue?: string;
    endAt?: string | null;
    wallet?: string;
  } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const claimed = parseWallet(body.wallet);
  if (claimed && claimed !== proof.wallet) {
    return NextResponse.json(
      { ok: false, error: "Wallet proof does not match request" },
      { status: 403 }
    );
  }
  const creatorWallet = proof.wallet;

  const question = body.question?.trim();
  if (!question || question.length < 8) {
    return NextResponse.json(
      { ok: false, error: "Question must be at least 8 characters" },
      { status: 400 }
    );
  }

  if (body.endAt) {
    const endMs = Date.parse(body.endAt);
    // Compare calendar days in UTC ISO date form (YYYY-MM-DD).
    const endDay = Number.isFinite(endMs)
      ? new Date(endMs).toISOString().slice(0, 10)
      : "";
    const today = new Date();
    const todayDay = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, "0")}-${String(today.getUTCDate()).padStart(2, "0")}`;
    // Also accept local-today strings that are still "today" for the user.
    const localToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    const minDay = todayDay < localToday ? todayDay : localToday;
    if (!endDay || endDay < minDay) {
      return NextResponse.json(
        { ok: false, error: "Deadline must be today or later" },
        { status: 400 }
      );
    }
  }

  const targetVenue = (body.targetVenue ?? "unspecified") as TargetVenue;
  if (!VENUES.has(targetVenue)) {
    return NextResponse.json({ ok: false, error: "Invalid target venue" }, { status: 400 });
  }
  if (NO_CREATE_API.has(targetVenue)) {
    return NextResponse.json(
      {
        ok: false,
        error: `${targetVenue} does not offer a create-market API — pick PREDICT, Kash, or World`,
      },
      { status: 400 }
    );
  }

  // Planned venues: save draft only.
  if (STAGE_ONLY.has(targetVenue)) {
    const row = await createProposedMarket({
      question,
      resolutionNotes: body.resolutionNotes,
      sourceNewsId: body.sourceNewsId,
      sourceHeadline: body.sourceHeadline,
      sourceUrl: body.sourceUrl,
      sourcePlatform: body.sourcePlatform,
      targetVenue,
      endAt: body.endAt,
      status: "draft",
      creatorWallet,
    });
    if (!row) {
      return NextResponse.json(
        { ok: false, error: "Could not save draft — run db:migrate if needed" },
        { status: 500 }
      );
    }
    return NextResponse.json({
      ok: true,
      market: row,
      next: "Draft saved in My markets. Publish when this venue’s create rail is ready.",
    });
  }

  // Kash: conversation draft → quote → submit for review (markets:write).
  if (targetVenue === "kash") {
    if (!kashConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          error: "Kash create needs KASH_API_KEY with markets:write",
        },
        { status: 503 }
      );
    }

    const created = await createKashMarketRequest({
      question,
      resolutionNotes: body.resolutionNotes,
      endAt: body.endAt,
      submit: true,
    });
    if (!created.ok) {
      // Keep a local draft so the user does not lose the form.
      await createProposedMarket({
        question,
        resolutionNotes: body.resolutionNotes,
        sourceNewsId: body.sourceNewsId,
        sourceHeadline: body.sourceHeadline,
        sourceUrl: body.sourceUrl,
        sourcePlatform: body.sourcePlatform,
        targetVenue: "kash",
        endAt: body.endAt,
        status: "draft",
        creatorWallet,
      });
      return NextResponse.json(
        {
          ok: false,
          error: created.error,
          blockers: created.blockers,
          conversationId: created.conversationId,
        },
        { status: 502 }
      );
    }

    // Live market UUID vs request id (prefix so My markets does not treat it as a case id).
    const marketRef = created.marketId ?? `req:${created.requestId}`;
    const status = created.marketId ? "launched" : "staged";
    const row = await createProposedMarket({
      question,
      resolutionNotes: body.resolutionNotes,
      sourceNewsId: body.sourceNewsId,
      sourceHeadline: body.sourceHeadline,
      sourceUrl: body.sourceUrl,
      sourcePlatform: body.sourcePlatform,
      targetVenue: "kash",
      endAt: body.endAt,
      status,
      marketPda: marketRef,
      creatorWallet,
    });

    return NextResponse.json({
      ok: true,
      market: row
        ? { ...row, status, market_pda: marketRef }
        : {
            id: "0",
            question,
            market_pda: marketRef,
            status,
            target_venue: "kash",
            creator_wallet: creatorWallet,
          },
      kashUrl: created.marketId
        ? kashMarketUrl(created.marketId)
        : kashRequestUrl(created.requestId),
      requestId: created.requestId,
      conversationId: created.conversationId,
      next: created.message,
    });
  }

  if (targetVenue !== "predict") {
    return NextResponse.json(
      { ok: false, error: "Unsupported target venue" },
      { status: 400 }
    );
  }

  // PREDICT: draft + live createMarket on pm-AMM.
  const authority = getAuthority();
  if (!authority) {
    return NextResponse.json(
      { ok: false, error: "Solana authority is not configured" },
      { status: 503 }
    );
  }

  const durationSecs = durationFromEnd(body.endAt);
  const name = truncateBytes(question.replace(/\s+/g, " ").trim(), 64);

  const depositUsdc = bootstrapDepositUsdc();
  let created: { marketId: number; marketPda: string; signature: string };
  try {
    created = await signingPmAmm(authority).send.createMarket({
      name,
      durationSecs,
      initialPriceBps: 5000,
      depositUsdc,
    });
  } catch (e) {
    const mapped = mapAnchorError(e);
    const raw = e instanceof Error ? e.message : String(e);
    const error =
      /insufficient|0x1\b|debit an account|could not find account/i.test(raw)
        ? "Authority needs Devnet SOL + mUSDC to seed the pool (or set MIRROR_DEPOSIT_USDC)"
        : (mapped?.msg ?? raw.slice(0, 200));
    return NextResponse.json({ ok: false, error }, { status: 502 });
  }

  const row = await createProposedMarket({
    question,
    resolutionNotes: body.resolutionNotes,
    sourceNewsId: body.sourceNewsId,
    sourceHeadline: body.sourceHeadline,
    sourceUrl: body.sourceUrl,
    sourcePlatform: body.sourcePlatform,
    targetVenue: "predict",
    endAt: body.endAt,
    status: "launched",
    marketPda: created.marketPda,
    creatorWallet,
  });

  if (!row) {
    // On-chain succeeded; still return success with pda.
    return NextResponse.json({
      ok: true,
      market: {
        id: "0",
        question,
        market_pda: created.marketPda,
        status: "launched",
        target_venue: "predict",
        creator_wallet: creatorWallet,
      },
      explorerUrl: explorerTxUrl(created.signature),
      next: "Live on PREDICT. Open it from My markets.",
    });
  }

  await markProposedLaunched(row.id, created.marketPda);

  return NextResponse.json({
    ok: true,
    market: { ...row, status: "launched", market_pda: created.marketPda },
    explorerUrl: explorerTxUrl(created.signature),
    next: "Live on PREDICT. Trade it from My markets.",
  });
}
