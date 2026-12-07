import { Connection, PublicKey } from "@solana/web3.js";

export const SOLANA_CLUSTER = "devnet" as const;

export const SOLANA_RPC_URL =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() || "https://api.devnet.solana.com";

export const PM_AMM_PROGRAM_ID = new PublicKey(
  "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y"
);

export const MUSDC_MINT = new PublicKey(
  "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ"
);

export const PM_AMM_FAUCET_URL = "https://pm-amm-devnet.vercel.app/api/faucet";

export const MEMO_PROGRAM_ID = new PublicKey(
  "MemoSq4gqABAXKb96qnH8TuXk5cR6znPJH7nhN7uPBF"
);

let cached: Connection | null = null;

export function getConnection(): Connection {
  if (!cached) cached = new Connection(SOLANA_RPC_URL, "confirmed");
  return cached;
}

export function explorerTxUrl(signature: string): string {
  return `https://solscan.io/tx/${signature}?cluster=${SOLANA_CLUSTER}`;
}

export function explorerAccountUrl(address: string): string {
  return `https://solscan.io/account/${address}?cluster=${SOLANA_CLUSTER}`;
}
