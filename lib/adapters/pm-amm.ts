import { PublicKey } from "@solana/web3.js";
import {
  readOnlyPmAmm,
  toPmAmmMarket,
  type PmAmmMarket,
} from "@/lib/pm-amm/client";
import { fetchMarkets } from "@/lib/pm-amm/helpers";
import { PM_AMM_PROGRAM_ID, getConnection } from "@/lib/solana/connection";

const MARKET_ACCOUNT_SIZE = 443;
/** Market layout: disc 8 + authority 32 + marketId 8 + 4 pubkeys 128 → startTs at 176, endTs at 184. */
const START_TS_OFFSET = 176;
const AUTHORITY_OFFSET = 8;
const CACHE_MS = 5 * 60_000;

let recentCache: { at: number; pdas: string[] } | null = null;
let inflight: Promise<string[]> | null = null;

/**
 * The program holds 12k+ markets; pulling them all takes ~40s. Slice just the
 * timestamps, keep open markets ordered by start time, then batch-load those.
 */
async function loadRecentOpenPdas(limit: number): Promise<string[]> {
  const accounts = await getConnection().getProgramAccounts(PM_AMM_PROGRAM_ID, {
    filters: [{ dataSize: MARKET_ACCOUNT_SIZE }],
    dataSlice: { offset: START_TS_OFFSET, length: 16 },
  });
  const now = Math.floor(Date.now() / 1000);
  return accounts
    .map((a) => ({
      pda: a.pubkey.toBase58(),
      start: Number(a.account.data.readBigInt64LE(0)),
      end: Number(a.account.data.readBigInt64LE(8)),
    }))
    .filter((r) => r.end > now + 120)
    .sort((a, b) => b.start - a.start)
    .slice(0, limit)
    .map((r) => r.pda);
}

async function recentOpenPdas(limit: number): Promise<string[]> {
  const fresh = recentCache && Date.now() - recentCache.at < CACHE_MS;
  if (fresh) return recentCache!.pdas;
  if (!inflight) {
    inflight = loadRecentOpenPdas(limit)
      .then((pdas) => {
        recentCache = { at: Date.now(), pdas };
        return pdas;
      })
      .finally(() => {
        inflight = null;
      });
  }
  // Serve stale data immediately while a refresh runs.
  if (recentCache) return recentCache.pdas;
  return inflight;
}

export async function getPmAmmMarkets(
  pdas: string[]
): Promise<Map<string, PmAmmMarket>> {
  const out = new Map<string, PmAmmMarket>();
  if (pdas.length === 0) return out;
  try {
    const keys = pdas.map((p) => new PublicKey(p));
    const accounts = await fetchMarkets(readOnlyPmAmm(), keys);
    accounts.forEach((acc, i) => {
      if (acc) out.set(pdas[i]!, toPmAmmMarket(pdas[i]!, acc));
    });
  } catch (error) {
    console.error("[pm-amm] batch fetch failed", error);
  }
  return out;
}

/** Markets created by a given authority (e.g. Vantage mirrors). */
export async function listPmAmmMarketsByAuthority(
  authority: PublicKey
): Promise<PmAmmMarket[]> {
  try {
    const rows = await readOnlyPmAmm().program.account.market.all([
      { dataSize: MARKET_ACCOUNT_SIZE },
      { memcmp: { offset: AUTHORITY_OFFSET, bytes: authority.toBase58() } },
    ]);
    return rows.map((r) =>
      toPmAmmMarket(
        r.publicKey.toBase58(),
        r.account as unknown as Parameters<typeof toPmAmmMarket>[1]
      )
    );
  } catch (error) {
    console.error("[pm-amm] authority list failed", error);
    return [];
  }
}

/** Recent open public pm-AMM markets on devnet. */
export async function listPmAmmMarkets(limit = 30): Promise<PmAmmMarket[]> {
  try {
    const pdas = await recentOpenPdas(limit);
    const map = await getPmAmmMarkets(pdas);
    return pdas
      .map((p) => map.get(p))
      .filter((m): m is PmAmmMarket => Boolean(m && !m.resolved && m.secondsLeft > 0));
  } catch (error) {
    console.error("[pm-amm] list failed", error);
    return [];
  }
}
