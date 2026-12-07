import { PublicKey } from "@solana/web3.js";
import { NextResponse } from "next/server";
import { mapAnchorError } from "@pm-amm/sdk";
import { marketState } from "@/lib/pm-amm/helpers";
import { signingPmAmm } from "@/lib/pm-amm/client";
import { getAuthority } from "@/lib/solana/authority";
import { explorerTxUrl } from "@/lib/solana/connection";
import { bootstrapDepositUsdc } from "@/lib/solana/bootstrap-deposit";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Authority deposits mUSDC into an empty PREDICT market so swaps can fill. */
export async function POST(request: Request) {
  let body: { pda?: string; amountUsdc?: number } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  let market: PublicKey;
  try {
    market = new PublicKey(String(body.pda ?? "").trim());
  } catch {
    return NextResponse.json({ ok: false, error: "Valid market pda required" }, { status: 400 });
  }

  const authority = getAuthority();
  if (!authority) {
    return NextResponse.json(
      { ok: false, error: "Solana authority is not configured" },
      { status: 503 }
    );
  }

  const amountUsdc = Math.max(
    1,
    Number(body.amountUsdc) > 0 ? Number(body.amountUsdc) : bootstrapDepositUsdc()
  );

  const client = signingPmAmm(authority);
  try {
    const account = await client.fetchMarket(market);
    if (!account) {
      return NextResponse.json({ ok: false, error: "Market not found on Devnet" }, { status: 404 });
    }
    const state = marketState(account);
    if (state.resolved || state.expired) {
      return NextResponse.json(
        { ok: false, error: "Market is closed — cannot seed liquidity" },
        { status: 409 }
      );
    }

    const signature = await client.send.depositLiquidity(market, amountUsdc);
    return NextResponse.json({
      ok: true,
      amountUsdc,
      signature,
      explorerUrl: explorerTxUrl(signature),
    });
  } catch (e) {
    const mapped = mapAnchorError(e);
    const raw = e instanceof Error ? e.message : String(e);
    const error =
      /insufficient|0x1\b|debit an account|could not find account/i.test(raw)
        ? "Authority needs Devnet mUSDC to seed the pool — faucet the authority wallet first"
        : (mapped?.msg ?? raw.slice(0, 200));
    return NextResponse.json({ ok: false, error }, { status: 502 });
  }
}
