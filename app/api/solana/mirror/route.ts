import { NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getMarketCaseById } from "@/lib/intel-live";
import { signingPmAmm } from "@/lib/pm-amm/client";
import { getAuthority } from "@/lib/solana/authority";
import { explorerTxUrl } from "@/lib/solana/connection";
import { getMirrorByConditionId } from "@/lib/venues";

export const runtime = "nodejs";
export const maxDuration = 60;

const MIN_DURATION_SECS = 300;
const MAX_DURATION_SECS = 365 * 24 * 3600;

function truncateBytes(text: string, max: number): string {
  const enc = new TextEncoder();
  if (enc.encode(text).length <= max) return text;
  let out = text;
  while (enc.encode(`${out}…`).length > max) out = out.slice(0, -1);
  return `${out.trimEnd()}…`;
}

function mirrorName(m: { headline: string; event_title: string | null; group_item_title: string | null }) {
  const base =
    m.event_title && m.group_item_title ? `${m.event_title}: ${m.group_item_title}` : m.headline;
  return truncateBytes(base.replace(/\s+/g, " ").trim(), 64);
}

export async function POST(request: Request) {
  let body: {
    conditionId?: string;
    eventSlug?: string | null;
    /** Override seed liquidity; 0 = create market with no deposit. */
    depositUsdc?: number;
  } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }
  const conditionId = body.conditionId?.trim();
  if (!conditionId) {
    return NextResponse.json({ ok: false, error: "conditionId required" }, { status: 400 });
  }

  const existing = await getMirrorByConditionId(conditionId);
  if (existing) {
    return NextResponse.json({
      ok: true,
      existing: true,
      marketPda: existing.market_pda,
      signature: existing.signature,
    });
  }

  const authority = getAuthority();
  if (!authority) {
    return NextResponse.json(
      { ok: false, error: "Solana authority is not configured on this deployment" },
      { status: 503 }
    );
  }

  const dailyLimit = Number(process.env.MIRROR_DAILY_LIMIT ?? 20);
  try {
    const [{ n }] = (await sql()`
      SELECT COUNT(*)::int AS n FROM mirrored_markets WHERE created_at > now() - interval '24 hours'
    `) as Array<{ n: number }>;
    if (n >= dailyLimit) {
      return NextResponse.json(
        { ok: false, error: "Daily mirror limit reached — try again tomorrow" },
        { status: 429 }
      );
    }
  } catch {
    // Table missing or DB down: fall through, insert will fail soft.
  }

  const market = await getMarketCaseById(conditionId, { eventSlug: body.eventSlug });
  if (!market) {
    return NextResponse.json({ ok: false, error: "Polymarket market not found" }, { status: 404 });
  }
  if (market.closed || market.yes_price == null) {
    return NextResponse.json(
      { ok: false, error: "Market is closed or has no live price" },
      { status: 409 }
    );
  }

  const endMs = market.end_at ? Date.parse(market.end_at) : NaN;
  if (!Number.isFinite(endMs)) {
    return NextResponse.json(
      { ok: false, error: "Market has no scheduled end date to mirror" },
      { status: 409 }
    );
  }
  const durationSecs = Math.min(
    MAX_DURATION_SECS,
    Math.max(MIN_DURATION_SECS, Math.floor((endMs - Date.now()) / 1000))
  );
  const initialPriceBps = Math.min(9900, Math.max(100, Math.round(market.yes_price * 10_000)));
  const depositUsdc =
    body.depositUsdc != null
      ? Math.max(0, Number(body.depositUsdc) || 0)
      : Number(process.env.MIRROR_DEPOSIT_USDC ?? 50);
  const name = mirrorName(market);

  let created: { marketId: number; marketPda: string; signature: string };
  try {
    created = await signingPmAmm(authority).send.createMarket({
      name,
      durationSecs,
      initialPriceBps,
      depositUsdc: depositUsdc > 0 ? depositUsdc : undefined,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const hint = /insufficient|0x1\b|debit an account/i.test(msg)
      ? "Authority wallet needs devnet SOL and mUSDC"
      : msg.slice(0, 200);
    return NextResponse.json({ ok: false, error: hint }, { status: 502 });
  }

  const endAt = new Date(Date.now() + durationSecs * 1000).toISOString();
  try {
    await sql()`
      INSERT INTO mirrored_markets
        (condition_id, event_slug, headline, market_pda, market_id, initial_price_bps, end_at, signature)
      VALUES
        (${market.id}, ${market.event_slug}, ${name}, ${created.marketPda},
         ${String(created.marketId)}, ${initialPriceBps}, ${endAt}, ${created.signature})
      ON CONFLICT (condition_id) DO NOTHING
    `;
  } catch (e) {
    console.error("[mirror] insert failed", e);
  }

  return NextResponse.json({
    ok: true,
    marketPda: created.marketPda,
    signature: created.signature,
    explorerUrl: explorerTxUrl(created.signature),
  });
}
