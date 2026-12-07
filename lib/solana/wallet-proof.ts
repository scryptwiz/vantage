import { PublicKey } from "@solana/web3.js";
import bs58 from "bs58";
import nacl from "tweetnacl";

const MAX_AGE_MS = 15 * 60 * 1000;
const PREFIX = "vantage-wallet-proof";

export function buildWalletProofMessage(wallet: string, ts: number): string {
  return `${PREFIX}\nwallet:${wallet}\nts:${ts}`;
}

export function parseWalletProofHeaders(request: Request): {
  wallet: string | null;
  ts: number | null;
  signature: string | null;
} {
  return {
    wallet: request.headers.get("x-vantage-wallet")?.trim() || null,
    ts: Number(request.headers.get("x-vantage-ts") || NaN),
    signature: request.headers.get("x-vantage-sig")?.trim() || null,
  };
}

/** Verify an ed25519 wallet signature over the proof message. */
export function verifyWalletProof(input: {
  wallet: string;
  ts: number;
  signature: string;
}): { ok: true; wallet: string } | { ok: false; error: string } {
  let key: PublicKey;
  try {
    key = new PublicKey(input.wallet);
  } catch {
    return { ok: false, error: "Invalid wallet" };
  }
  if (!Number.isFinite(input.ts) || Math.abs(Date.now() - input.ts) > MAX_AGE_MS) {
    return { ok: false, error: "Wallet proof expired — reconnect and try again" };
  }
  let sig: Uint8Array;
  try {
    sig = bs58.decode(input.signature);
  } catch {
    return { ok: false, error: "Invalid wallet proof signature" };
  }
  const msg = new TextEncoder().encode(buildWalletProofMessage(key.toBase58(), input.ts));
  const ok = nacl.sign.detached.verify(msg, sig, key.toBytes());
  if (!ok) return { ok: false, error: "Wallet proof failed" };
  return { ok: true, wallet: key.toBase58() };
}

export function requireWalletProof(request: Request):
  | { ok: true; wallet: string }
  | { ok: false; error: string; status: number } {
  const { wallet, ts, signature } = parseWalletProofHeaders(request);
  if (!wallet || !signature || ts == null || !Number.isFinite(ts)) {
    return {
      ok: false,
      error: "Sign in with your wallet to view private markets",
      status: 401,
    };
  }
  const verified = verifyWalletProof({ wallet, ts, signature });
  if (!verified.ok) return { ok: false, error: verified.error, status: 401 };
  return { ok: true, wallet: verified.wallet };
}
