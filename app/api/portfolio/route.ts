import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { NextResponse } from "next/server";
import { getPmAmmMarkets } from "@/lib/adapters/pm-amm";
import { readOnlyPmAmm } from "@/lib/pm-amm/client";
import { MUSDC_MINT, getConnection } from "@/lib/solana/connection";
import { caseHref, listMirroredMarkets, predictHref } from "@/lib/venues";

export const runtime = "nodejs";

export type PortfolioPosition = {
  pda: string;
  name: string;
  side: "yes" | "no";
  contracts: number;
  price: number;
  value: number;
  resolved: boolean;
  winner: "yes" | "no" | null;
  secondsLeft: number;
  href: string;
  caseHref: string | null;
};

export type PortfolioResponse = {
  ok: true;
  wallet: string;
  sol: number;
  musdc: number;
  positions: PortfolioPosition[];
};

/**
 * Wallet balances plus PREDICT positions. Candidate markets are Vantage mirrors
 * plus any PDAs the browser has traded (`?pdas=a,b`).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  let owner: PublicKey;
  try {
    owner = new PublicKey(url.searchParams.get("wallet") ?? "");
  } catch {
    return NextResponse.json({ ok: false, error: "Valid wallet required" }, { status: 400 });
  }
  const extra = (url.searchParams.get("pdas") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => {
      try {
        new PublicKey(s);
        return true;
      } catch {
        return false;
      }
    })
    .slice(0, 40);

  const conn = getConnection();
  try {
    const [lamports, classic, t22, mirrors] = await Promise.all([
      conn.getBalance(owner),
      conn.getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID }),
      conn
        .getParsedTokenAccountsByOwner(owner, { programId: TOKEN_2022_PROGRAM_ID })
        .catch(() => ({ value: [] })),
      listMirroredMarkets(),
    ]);

    const balances = new Map<string, number>();
    for (const { account } of [...classic.value, ...t22.value]) {
      const info = (account.data as { parsed?: { info?: { mint?: string; tokenAmount?: { uiAmount?: number } } } })
        .parsed?.info;
      const mint = info?.mint;
      const amt = info?.tokenAmount?.uiAmount ?? 0;
      if (mint && amt > 0) balances.set(mint, (balances.get(mint) ?? 0) + amt);
    }

    const client = readOnlyPmAmm();
    const mirrorByPda = new Map(mirrors.map((m) => [m.market_pda, m]));
    const candidates = [...new Set([...mirrors.map((m) => m.market_pda), ...extra])];
    const held: Array<{ pda: string; side: "yes" | "no"; contracts: number }> = [];
    for (const pda of candidates) {
      const key = new PublicKey(pda);
      const yes = balances.get(client.yesMint(key).toBase58()) ?? 0;
      const no = balances.get(client.noMint(key).toBase58()) ?? 0;
      if (yes > 0) held.push({ pda, side: "yes", contracts: yes });
      if (no > 0) held.push({ pda, side: "no", contracts: no });
    }

    const markets = await getPmAmmMarkets([...new Set(held.map((h) => h.pda))]);
    const positions: PortfolioPosition[] = held.flatMap((h) => {
      const m = markets.get(h.pda);
      if (!m) return [];
      const price = h.side === "yes" ? m.price : 1 - m.price;
      const mirror = mirrorByPda.get(h.pda);
      return [
        {
          pda: h.pda,
          name: m.name,
          side: h.side,
          contracts: h.contracts,
          price,
          value: h.contracts * price,
          resolved: m.resolved,
          winner: m.winner,
          secondsLeft: m.secondsLeft,
          href: predictHref(h.pda),
          caseHref: mirror ? caseHref(mirror.condition_id, mirror.event_slug) : null,
        },
      ];
    });

    return NextResponse.json({
      ok: true,
      wallet: owner.toBase58(),
      sol: lamports / LAMPORTS_PER_SOL,
      musdc: balances.get(MUSDC_MINT.toBase58()) ?? 0,
      positions,
    } satisfies PortfolioResponse);
  } catch (e) {
    const error = e instanceof Error ? e.message : "Portfolio lookup failed";
    return NextResponse.json({ ok: false, error }, { status: 502 });
  }
}
