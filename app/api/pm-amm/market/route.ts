import { PublicKey } from "@solana/web3.js";
import { NextResponse } from "next/server";
import { readOnlyPmAmm, toPmAmmMarket } from "@/lib/pm-amm/client";
import { marketState, quoteSwap } from "@/lib/pm-amm/helpers";

export const runtime = "nodejs";

/** Lightweight market + optional quote for the Portfolio review card. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const pda = url.searchParams.get("pda") ?? "";
  let key: PublicKey;
  try {
    key = new PublicKey(pda);
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid pda" }, { status: 400 });
  }
  const side = url.searchParams.get("side") === "no" ? "no" : "yes";
  const usd = Math.min(Math.max(Number(url.searchParams.get("usd") ?? 0) || 0, 0), 10_000);

  try {
    const account = await readOnlyPmAmm().fetchMarket(key);
    if (!account) {
      return NextResponse.json({ ok: false, error: "Market not found" }, { status: 404 });
    }
    const market = toPmAmmMarket(pda, account);
    const state = marketState(account);
    /** Approximate USDC depth from YES+NO reserves (human units). */
    const liquidityUsdc = Math.max(0, (state.x + state.y) / 1e6);
    const emptyPool = state.lEff <= 0 || liquidityUsdc < 0.5;

    let quote: {
      contracts: number;
      avgPrice: number;
      fee: number;
      minOut: number;
    } | null = null;
    if (usd > 0 && !market.resolved && market.secondsLeft > 0 && !emptyPool) {
      const q = quoteSwap(account, side === "yes" ? "usdcToYes" : "usdcToNo", Math.round(usd * 1e6));
      const contracts = q.out / 1e6;
      quote = {
        contracts,
        avgPrice: contracts > 0 ? usd / contracts : 0,
        fee: q.fee / 1e6,
        minOut: Math.floor((q.out * 9900) / 10_000) / 1e6,
      };
    }

    return NextResponse.json({
      ok: true,
      market: {
        pda: market.pda,
        name: market.name,
        price: market.price,
        secondsLeft: market.secondsLeft,
        resolved: market.resolved,
        winner: market.winner,
        url: market.url,
        liquidityUsdc,
        emptyPool,
      },
      quote,
    });
  } catch (e) {
    const error = e instanceof Error ? e.message : "Lookup failed";
    return NextResponse.json({ ok: false, error }, { status: 502 });
  }
}
