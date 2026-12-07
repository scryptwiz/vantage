import { NextResponse } from "next/server";
import { mapAnchorError } from "@pm-amm/sdk";
import { parseMarketEndMs } from "@/lib/format-market-time";
import { signingPmAmm } from "@/lib/pm-amm/client";
import {
  createProposedMarket,
  listProposedMarkets,
  markProposedLaunched,
  type TargetVenue,
} from "@/lib/proposed-markets";
import { getAuthority } from "@/lib/solana/authority";
import { bootstrapDepositUsdc } from "@/lib/solana/bootstrap-deposit";
import { explorerTxUrl } from "@/lib/solana/connection";

export const runtime = "nodejs";
export const maxDuration = 60;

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
const STAGE_ONLY = new Set<TargetVenue>(["kash", "world", "unspecified"]);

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

export async function GET() {
  const rows = await listProposedMarkets();
  return NextResponse.json({ ok: true, markets: rows });
}

export async function POST(request: Request) {
  let body: {
    question?: string;
    resolutionNotes?: string | null;
    sourceNewsId?: string | null;
    sourceHeadline?: string | null;
    sourceUrl?: string | null;
    sourcePlatform?: string | null;
    targetVenue?: string;
    endAt?: string | null;
  } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const question = body.question?.trim();
  if (!question || question.length < 8) {
    return NextResponse.json(
      { ok: false, error: "Question must be at least 8 characters" },
      { status: 400 }
    );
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
  if (STAGE_ONLY.has(targetVenue) || targetVenue !== "predict") {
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
