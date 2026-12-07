import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";

let cached: Keypair | null | undefined;

/** Server keypair that signs ledger records and creates/resolves mirrored markets. */
export function getAuthority(): Keypair | null {
  if (cached !== undefined) return cached;
  const raw = process.env.LEDGER_AUTHORITY_SECRET?.trim();
  if (!raw) {
    cached = null;
    return cached;
  }
  try {
    const bytes = raw.startsWith("[")
      ? Uint8Array.from(JSON.parse(raw) as number[])
      : bs58.decode(raw);
    cached = Keypair.fromSecretKey(bytes);
  } catch {
    console.error("[solana] LEDGER_AUTHORITY_SECRET is not a valid secret key");
    cached = null;
  }
  return cached;
}
