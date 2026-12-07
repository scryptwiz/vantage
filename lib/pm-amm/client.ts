import { AnchorProvider } from "@anchor-lang/core";
import { PmAmmClient, type MarketAccount } from "@pm-amm/sdk";
import type {
  Keypair,
  Transaction,
  VersionedTransaction,
} from "@solana/web3.js";
import { marketState } from "@/lib/pm-amm/helpers";
import {
  MUSDC_MINT,
  PM_AMM_PROGRAM_ID,
  getConnection,
} from "@/lib/solana/connection";

export type PmAmmMarket = {
  pda: string;
  /** Random u64 on this program — keep as a string. */
  marketId: string;
  name: string;
  price: number;
  endTs: number;
  secondsLeft: number;
  resolved: boolean;
  winner: "yes" | "no" | null;
  authority: string;
  url: string;
};

export function pmAmmMarketUrl(marketId: string): string {
  return `https://pm-amm-devnet.vercel.app/market/${marketId}`;
}

export function decodeMarketName(bytes: number[]): string {
  const end = bytes.indexOf(0);
  return Buffer.from(end === -1 ? bytes : bytes.slice(0, end))
    .toString("utf8")
    .trim();
}

export function toPmAmmMarket(pda: string, m: MarketAccount): PmAmmMarket {
  const s = marketState(m);
  const marketId = m.marketId.toString();
  return {
    pda,
    marketId,
    name: decodeMarketName(m.name),
    price: s.price,
    endTs: m.endTs.toNumber(),
    secondsLeft: s.secondsLeft,
    resolved: s.resolved,
    winner: s.winner,
    authority: m.authority.toBase58(),
    url: pmAmmMarketUrl(marketId),
  };
}

export function readOnlyPmAmm(): PmAmmClient {
  return PmAmmClient.readOnly(getConnection(), PM_AMM_PROGRAM_ID, MUSDC_MINT);
}

/** Signing client for the server authority (mirror + resolve). */
export function signingPmAmm(authority: Keypair): PmAmmClient {
  const wallet = {
    publicKey: authority.publicKey,
    payer: authority,
    async signTransaction<T extends Transaction | VersionedTransaction>(tx: T) {
      if ("version" in tx) tx.sign([authority]);
      else tx.partialSign(authority);
      return tx;
    },
    async signAllTransactions<T extends Transaction | VersionedTransaction>(
      txs: T[]
    ) {
      for (const tx of txs) {
        if ("version" in tx) tx.sign([authority]);
        else tx.partialSign(authority);
      }
      return txs;
    },
  };
  const provider = new AnchorProvider(getConnection(), wallet, {
    commitment: "confirmed",
  });
  return PmAmmClient.fromProvider(provider, PM_AMM_PROGRAM_ID, MUSDC_MINT);
}
