import { PublicKey } from "@solana/web3.js";
import { NextResponse } from "next/server";
import { PM_AMM_FAUCET_URL } from "@/lib/solana/connection";

export const runtime = "nodejs";

/** Proxies the PREDICT devnet faucet (test mUSDC); forwards its errors verbatim. */
export async function POST(request: Request) {
  let wallet = "";
  try {
    wallet = String(((await request.json()) as { wallet?: string }).wallet ?? "").trim();
    new PublicKey(wallet);
  } catch {
    return NextResponse.json({ ok: false, error: "Valid wallet address required" }, { status: 400 });
  }

  try {
    const res = await fetch(PM_AMM_FAUCET_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ wallet }),
      signal: AbortSignal.timeout(30_000),
    });
    const text = await res.text();
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text.slice(0, 200) };
    }
    if (!res.ok) {
      const error = String(data.error ?? data.message ?? `Faucet returned ${res.status}`);
      return NextResponse.json({ ok: false, error }, { status: res.status });
    }
    return NextResponse.json({ ok: true, ...data });
  } catch (e) {
    const error = e instanceof Error ? e.message : "Faucet unreachable";
    return NextResponse.json({ ok: false, error }, { status: 502 });
  }
}
