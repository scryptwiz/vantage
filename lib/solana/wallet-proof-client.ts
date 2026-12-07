"use client";

import bs58 from "bs58";
import { buildWalletProofMessage } from "@/lib/solana/wallet-proof";

type Cache = { wallet: string; ts: number; signature: string };

/** Re-prompt a bit before the server’s 15m window expires. */
const CLIENT_TTL_MS = 12 * 60 * 1000;
const memory = new Map<string, Cache>();

function storageKey(wallet: string) {
  return `vantage:wallet-proof:${wallet}`;
}

function readSession(wallet: string): Cache | null {
  try {
    const raw = sessionStorage.getItem(storageKey(wallet));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Cache;
    if (
      parsed?.wallet === wallet &&
      typeof parsed.ts === "number" &&
      typeof parsed.signature === "string" &&
      Date.now() - parsed.ts < CLIENT_TTL_MS
    ) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeSession(entry: Cache) {
  memory.set(entry.wallet, entry);
  try {
    sessionStorage.setItem(storageKey(entry.wallet), JSON.stringify(entry));
  } catch {
    // ignore
  }
}

export type SignMessageFn = (message: Uint8Array) => Promise<Uint8Array>;

/** Ask the wallet to sign a short-lived proof used for private API calls. */
export async function getWalletProofHeaders(
  wallet: string,
  signMessage: SignMessageFn | undefined
): Promise<Record<string, string>> {
  const cached = memory.get(wallet) ?? readSession(wallet);
  if (cached && Date.now() - cached.ts < CLIENT_TTL_MS) {
    memory.set(wallet, cached);
    return {
      "x-vantage-wallet": cached.wallet,
      "x-vantage-ts": String(cached.ts),
      "x-vantage-sig": cached.signature,
    };
  }

  if (!signMessage) {
    throw new Error("Wallet does not support message signing");
  }

  const ts = Date.now();
  const message = new TextEncoder().encode(buildWalletProofMessage(wallet, ts));
  const sigBytes = await signMessage(message);
  const entry: Cache = { wallet, ts, signature: bs58.encode(sigBytes) };
  writeSession(entry);

  return {
    "x-vantage-wallet": wallet,
    "x-vantage-ts": String(ts),
    "x-vantage-sig": entry.signature,
  };
}

export function clearWalletProof(wallet?: string) {
  if (wallet) {
    memory.delete(wallet);
    try {
      sessionStorage.removeItem(storageKey(wallet));
    } catch {
      // ignore
    }
    return;
  }
  memory.clear();
  try {
    const keys: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k?.startsWith("vantage:wallet-proof:")) keys.push(k);
    }
    for (const k of keys) sessionStorage.removeItem(k);
  } catch {
    // ignore
  }
}
