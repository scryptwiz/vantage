/**
 * Demo seed: Analyze a few short-dated Polymarket markets (commits verdicts to
 * Solana) and optionally Launch mirrors onto PREDICT. Soft-fails when the
 * authority wallet lacks SOL / mUSDC.
 *
 *   bun run scripts/seed-solana.ts
 *   APP_URL=https://… bun run scripts/seed-solana.ts --mirror
 *
 * Hits the running Next app — does not import Next cache helpers.
 */
import { getAuthority } from "../lib/solana/authority";
import { getConnection } from "../lib/solana/connection";

const APP = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const WANT_MIRROR = process.argv.includes("--mirror");
const MAX_ANALYZE = Number(process.env.SEED_ANALYZE_LIMIT ?? 4);
const MAX_MIRROR = Number(process.env.SEED_MIRROR_LIMIT ?? 2);

type BoardMarket = {
  id: string;
  headline: string;
  end_at: string | null;
  closed: boolean;
  event_slug: string | null;
};

async function loadCandidates(): Promise<BoardMarket[]> {
  const res = await fetch(`${APP}/api/markets?limit=25&offset=0`, {
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`GET /api/markets → ${res.status}`);
  const data = (await res.json()) as { markets?: BoardMarket[]; ok?: boolean };
  const markets = data.markets ?? [];
  const now = Date.now();
  const week = 7 * 24 * 3600_000;
  return markets
    .filter((m) => {
      if (m.closed || !m.end_at) return false;
      const end = Date.parse(m.end_at);
      return Number.isFinite(end) && end > now + 6 * 3600_000 && end < now + week;
    })
    .slice(0, Math.max(MAX_ANALYZE, MAX_MIRROR));
}

async function main() {
  const authority = getAuthority();
  if (!authority) {
    console.error("LEDGER_AUTHORITY_SECRET is not set — cannot seed.");
    process.exit(1);
  }
  const bal = await getConnection().getBalance(authority.publicKey);
  console.log(`Authority ${authority.publicKey.toBase58()} · ${(bal / 1e9).toFixed(4)} SOL`);
  if (bal < 50_000_000) {
    console.warn(
      "Low SOL. Fund via https://faucet.solana.com (GitHub login) then re-run."
    );
  }

  const candidates = await loadCandidates();
  if (candidates.length === 0) {
    console.log("No short-dated open markets found on the board.");
    return;
  }
  console.log(`Seeding ${candidates.length} markets against ${APP}`);

  let analyzed = 0;
  for (const m of candidates.slice(0, MAX_ANALYZE)) {
    const url = `${APP}/api/intelligence/${encodeURIComponent(m.id)}/analyze${
      m.event_slug ? `?event=${encodeURIComponent(m.event_slug)}` : ""
    }`;
    process.stdout.write(`Analyze ${m.headline.slice(0, 60)}… `);
    try {
      const res = await fetch(url, { method: "POST", headers: { accept: "application/json" } });
      const data = (await res.json()) as {
        ok?: boolean;
        ledger?: { signature?: string; mode?: string } | null;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        console.log(`fail ${data.error ?? res.status}`);
        continue;
      }
      analyzed += 1;
      console.log(
        data.ledger?.signature
          ? `ok · ${data.ledger.mode} ${data.ledger.signature.slice(0, 12)}…`
          : "ok · no ledger (authority soft-fail)"
      );
    } catch (e) {
      console.log(`error ${e instanceof Error ? e.message : e}`);
    }
  }

  let mirrored = 0;
  if (WANT_MIRROR) {
    for (const m of candidates.slice(0, MAX_MIRROR)) {
      process.stdout.write(`Mirror ${m.headline.slice(0, 60)}… `);
      try {
        const res = await fetch(`${APP}/api/solana/mirror`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          // 0 deposit until PREDICT faucet has mUSDC for the authority again.
          body: JSON.stringify({
            conditionId: m.id,
            eventSlug: m.event_slug,
            depositUsdc: Number(process.env.MIRROR_DEPOSIT_USDC ?? 0),
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          marketPda?: string;
          error?: string;
          existing?: boolean;
        };
        if (!res.ok || !data.ok) {
          console.log(`fail ${data.error ?? res.status}`);
          continue;
        }
        mirrored += 1;
        console.log(
          `${data.existing ? "exists" : "created"} · ${data.marketPda?.slice(0, 12)}…`
        );
      } catch (e) {
        console.log(`error ${e instanceof Error ? e.message : e}`);
      }
    }
  } else {
    console.log("Skipping mirrors (pass --mirror to Launch on Solana).");
  }

  console.log(`Done. analyzed=${analyzed} mirrored=${mirrored}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
