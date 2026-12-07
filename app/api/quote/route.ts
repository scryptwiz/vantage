import { PublicKey } from "@solana/web3.js";
import { estimateFill, getJupiterOrderbook } from "@/lib/adapters/jupiter";
import { fetchClobAsks } from "@/lib/adapters/polymarket-clob";
import { readOnlyPmAmm } from "@/lib/pm-amm/client";
import { quoteSwap } from "@/lib/pm-amm/helpers";

export const runtime = "nodejs";

type Quote = {
  ok: true;
  venue: "polymarket" | "jupiter" | "predict";
  side: "yes" | "no";
  usd: number;
  avgPrice: number | null;
  contracts: number | null;
  fee: number | null;
  note: string | null;
};

/**
 * Estimated fill for spending `usd` on one side.
 * polymarket: ?token=<clobTokenId>   jupiter: ?market=<marketId>   predict: ?pda=<market PDA>
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const venue = url.searchParams.get("venue");
  const side = url.searchParams.get("side") === "no" ? "no" : "yes";
  const usd = Math.min(Math.max(Number(url.searchParams.get("usd") ?? 100) || 100, 1), 100_000);

  const respond = (q: Omit<Quote, "ok" | "venue" | "side" | "usd">, v: Quote["venue"]) =>
    Response.json({ ok: true, venue: v, side, usd, ...q } satisfies Quote);

  try {
    if (venue === "polymarket") {
      const token = url.searchParams.get("token") ?? "";
      const fill = estimateFill(await fetchClobAsks(token), usd);
      return respond(
        {
          avgPrice: fill?.avgPrice ?? null,
          contracts: fill?.contracts ?? null,
          fee: null,
          note: fill ? null : "Book too thin for this size",
        },
        "polymarket"
      );
    }

    if (venue === "jupiter") {
      const market = url.searchParams.get("market") ?? "";
      const book = await getJupiterOrderbook(market);
      const fill = book ? estimateFill(side === "yes" ? book.yesAsks : book.noAsks, usd) : null;
      return respond(
        {
          avgPrice: fill?.avgPrice ?? null,
          contracts: fill?.contracts ?? null,
          fee: null,
          note: fill ? "Mainnet · execute on jup.ag" : "No depth for this size",
        },
        "jupiter"
      );
    }

    if (venue === "predict") {
      const pda = new PublicKey(url.searchParams.get("pda") ?? "");
      const market = await readOnlyPmAmm().fetchMarket(pda);
      if (!market) {
        return Response.json({ ok: false, error: "Market not found" }, { status: 404 });
      }
      const q = quoteSwap(market, side === "yes" ? "usdcToYes" : "usdcToNo", Math.round(usd * 1e6));
      const contracts = q.out / 1e6;
      return respond(
        {
          avgPrice: contracts > 0 ? usd / contracts : null,
          contracts,
          fee: q.fee / 1e6,
          note: "Devnet · 2% pool fee included",
        },
        "predict"
      );
    }

    return Response.json({ ok: false, error: "Unknown venue" }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Quote failed";
    return Response.json({ ok: false, error: message }, { status: 500 });
  }
}
