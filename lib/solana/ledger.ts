import { createHash } from "node:crypto";
import {
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import { getAuthority } from "@/lib/solana/authority";
import {
  explorerAccountUrl,
  explorerTxUrl,
  getConnection,
} from "@/lib/solana/connection";

export type LedgerStance = "lean_yes" | "lean_no" | "stay_away";
export type LedgerOutcome = "yes" | "no";
/** `memo` = seed-account commitment (public RPC lacks MemoSq4 on devnet). */
export type LedgerMode = "program" | "memo";

export type LedgerReceipt = {
  mode: LedgerMode;
  signature: string;
  explorerUrl: string;
  /** Verdict PDA in program mode; seed account address in memo mode. */
  pda: string | null;
  index: number | null;
};

export type TrackerState = {
  authority: string;
  total: number;
  resolved: number;
  correct: number;
  scored: number;
  brierSumBps: number;
};

export type OnchainVerdict = {
  pda: string;
  index: number;
  marketHash: string;
  stance: LedgerStance;
  confidenceBps: number;
  yesPriceBps: number;
  evidenceHash: string;
  createdAt: number;
  resolved: boolean;
  outcome: LedgerOutcome | null;
  correct: boolean;
  brierBps: number;
};

const STANCE_CODES: Record<LedgerStance, number> = {
  lean_yes: 0,
  lean_no: 1,
  stay_away: 2,
};
const STANCE_FROM_CODE: LedgerStance[] = ["lean_yes", "lean_no", "stay_away"];

export function ledgerProgramId(): PublicKey | null {
  const raw = process.env.LEDGER_PROGRAM_ID?.trim();
  if (!raw) return null;
  try {
    return new PublicKey(raw);
  } catch {
    return null;
  }
}

export function ledgerMode(): LedgerMode {
  return ledgerProgramId() ? "program" : "memo";
}

export function sha256Hex(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

/** Stable JSON: object keys sorted recursively so the hash is reproducible. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

function anchorDiscriminator(namespace: "global" | "account", name: string) {
  return createHash("sha256").update(`${namespace}:${name}`).digest().subarray(0, 8);
}

function toBps(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(1, Math.max(0, value)) * 10_000);
}

function trackerPda(programId: PublicKey, authority: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("tracker"), authority.toBuffer()],
    programId
  )[0];
}

function verdictPda(
  programId: PublicKey,
  authority: PublicKey,
  index: number
): PublicKey {
  const le = Buffer.alloc(4);
  le.writeUInt32LE(index);
  return PublicKey.findProgramAddressSync(
    [Buffer.from("verdict"), authority.toBuffer(), le],
    programId
  )[0];
}

function decodeTracker(data: Buffer): TrackerState {
  let o = 8;
  const authority = new PublicKey(data.subarray(o, o + 32)).toBase58();
  o += 32;
  const total = data.readUInt32LE(o);
  const resolved = data.readUInt32LE(o + 4);
  const correct = data.readUInt32LE(o + 8);
  const scored = data.readUInt32LE(o + 12);
  const brierSumBps = Number(data.readBigUInt64LE(o + 16));
  return { authority, total, resolved, correct, scored, brierSumBps };
}

function decodeVerdict(pda: PublicKey, data: Buffer): OnchainVerdict {
  let o = 8 + 32;
  const index = data.readUInt32LE(o);
  o += 4;
  const marketHash = data.subarray(o, o + 32).toString("hex");
  o += 32;
  const stance = STANCE_FROM_CODE[data[o]] ?? "stay_away";
  o += 1;
  const confidenceBps = data.readUInt16LE(o);
  const yesPriceBps = data.readUInt16LE(o + 2);
  o += 4;
  const evidenceHash = data.subarray(o, o + 32).toString("hex");
  o += 32;
  const createdAt = Number(data.readBigInt64LE(o));
  o += 8;
  const resolved = data[o] === 1;
  const outcomeCode = data[o + 1];
  const correct = data[o + 2] === 1;
  const brierBps = data.readUInt16LE(o + 3);
  return {
    pda: pda.toBase58(),
    index,
    marketHash,
    stance,
    confidenceBps,
    yesPriceBps,
    evidenceHash,
    createdAt,
    resolved,
    outcome: outcomeCode === 1 ? "yes" : outcomeCode === 2 ? "no" : null,
    correct,
    brierBps,
  };
}

async function send(ixs: TransactionInstruction[]): Promise<string> {
  const authority = getAuthority();
  if (!authority) throw new Error("LEDGER_AUTHORITY_SECRET is not set");
  const tx = new Transaction().add(...ixs);
  return sendAndConfirmTransaction(getConnection(), tx, [authority], {
    commitment: "confirmed",
  });
}

/**
 * Commit by creating a rent-exempt 0-byte account whose address is derived from
 * a 32-byte seed. Public `api.devnet.solana.com` currently fails Memo program
 * sims ("program does not exist"), so this is the durable fallback.
 */
async function commitSeedAccount(seed: string): Promise<{ signature: string; address: string }> {
  const authority = getAuthority();
  if (!authority) throw new Error("LEDGER_AUTHORITY_SECRET is not set");
  if (Buffer.byteLength(seed, "utf8") > 32) {
    throw new Error(`Seed too long (${Buffer.byteLength(seed)} > 32)`);
  }
  const address = await PublicKey.createWithSeed(
    authority.publicKey,
    seed,
    SystemProgram.programId
  );
  const conn = getConnection();
  const existing = await conn.getAccountInfo(address);
  if (existing) {
    // Idempotent: already committed this seed.
    return { signature: "already-committed", address: address.toBase58() };
  }
  const lamports = await conn.getMinimumBalanceForRentExemption(0);
  const ix = SystemProgram.createAccountWithSeed({
    fromPubkey: authority.publicKey,
    basePubkey: authority.publicKey,
    seed,
    newAccountPubkey: address,
    lamports,
    space: 0,
    programId: SystemProgram.programId,
  });
  const signature = await send([ix]);
  return { signature, address: address.toBase58() };
}

/** Record seed: `vr` + first 30 hex chars of evidence hash (32 bytes total). */
function recordSeed(evidenceHash: string): string {
  return `vr${evidenceHash.replace(/[^0-9a-f]/gi, "").slice(0, 30)}`;
}

/** Resolve seed: `rs` + first 28 hex of record sig hash + outcome digit. */
function resolveSeed(recordSignature: string, outcome: LedgerOutcome): string {
  const h = sha256Hex(`${recordSignature}:${outcome}`).slice(0, 28);
  return `rs${h}${outcome === "yes" ? "1" : "2"}`;
}

export async function fetchTracker(): Promise<TrackerState | null> {
  const programId = ledgerProgramId();
  const authority = getAuthority();
  if (!programId || !authority) return null;
  const info = await getConnection().getAccountInfo(
    trackerPda(programId, authority.publicKey)
  );
  if (!info) return null;
  return decodeTracker(info.data);
}

async function ensureTracker(programId: PublicKey): Promise<TrackerState> {
  const existing = await fetchTracker();
  if (existing) return existing;
  const authority = getAuthority()!;
  const ix = new TransactionInstruction({
    programId,
    keys: [
      {
        pubkey: trackerPda(programId, authority.publicKey),
        isSigner: false,
        isWritable: true,
      },
      { pubkey: authority.publicKey, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data: anchorDiscriminator("global", "init_tracker"),
  });
  await send([ix]);
  const created = await fetchTracker();
  if (!created) throw new Error("Tracker init did not land");
  return created;
}

export async function recordVerdict(input: {
  conditionId: string;
  stance: LedgerStance;
  confidence: number;
  yesPrice: number | null;
  evidenceHash: string;
}): Promise<LedgerReceipt> {
  const authority = getAuthority();
  if (!authority) throw new Error("LEDGER_AUTHORITY_SECRET is not set");
  const marketHash = sha256Hex(input.conditionId);
  const confidenceBps = toBps(input.confidence);
  const yesPriceBps = toBps(input.yesPrice ?? 0);
  const programId = ledgerProgramId();

  if (!programId) {
    // Seed embeds evidence hash; stance/price live in Neon + the evidence pack.
    void marketHash;
    void confidenceBps;
    void yesPriceBps;
    const committed = await commitSeedAccount(recordSeed(input.evidenceHash));
    const fresh = committed.signature !== "already-committed";
    return {
      mode: "memo",
      signature: fresh ? committed.signature : committed.address,
      explorerUrl: fresh
        ? explorerTxUrl(committed.signature)
        : explorerAccountUrl(committed.address),
      pda: committed.address,
      index: null,
    };
  }

  const tracker = await ensureTracker(programId);
  const index = tracker.total;
  const pda = verdictPda(programId, authority.publicKey, index);

  const data = Buffer.alloc(8 + 32 + 1 + 2 + 2 + 32);
  let o = 0;
  anchorDiscriminator("global", "record_verdict").copy(data, o);
  o += 8;
  Buffer.from(marketHash, "hex").copy(data, o);
  o += 32;
  data.writeUInt8(STANCE_CODES[input.stance], o);
  o += 1;
  data.writeUInt16LE(confidenceBps, o);
  o += 2;
  data.writeUInt16LE(yesPriceBps, o);
  o += 2;
  Buffer.from(input.evidenceHash, "hex").copy(data, o);

  const ix = new TransactionInstruction({
    programId,
    keys: [
      {
        pubkey: trackerPda(programId, authority.publicKey),
        isSigner: false,
        isWritable: true,
      },
      { pubkey: pda, isSigner: false, isWritable: true },
      { pubkey: authority.publicKey, isSigner: true, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
    ],
    data,
  });
  const signature = await send([ix]);
  return {
    mode: "program",
    signature,
    explorerUrl: explorerTxUrl(signature),
    pda: pda.toBase58(),
    index,
  };
}

export async function resolveVerdict(input: {
  pda: string | null;
  recordSignature: string;
  outcome: LedgerOutcome;
}): Promise<string> {
  const authority = getAuthority();
  if (!authority) throw new Error("LEDGER_AUTHORITY_SECRET is not set");
  const programId = ledgerProgramId();
  const outcomeCode = input.outcome === "yes" ? 1 : 2;

  if (!programId || !input.pda) {
    void outcomeCode;
    const committed = await commitSeedAccount(
      resolveSeed(input.recordSignature, input.outcome)
    );
    return committed.signature === "already-committed"
      ? committed.address
      : committed.signature;
  }

  const data = Buffer.alloc(9);
  anchorDiscriminator("global", "resolve_verdict").copy(data, 0);
  data.writeUInt8(outcomeCode, 8);
  const ix = new TransactionInstruction({
    programId,
    keys: [
      {
        pubkey: trackerPda(programId, authority.publicKey),
        isSigner: false,
        isWritable: true,
      },
      { pubkey: new PublicKey(input.pda), isSigner: false, isWritable: true },
      { pubkey: authority.publicKey, isSigner: true, isWritable: false },
    ],
    data,
  });
  return send([ix]);
}

export async function fetchVerdicts(): Promise<OnchainVerdict[]> {
  const programId = ledgerProgramId();
  if (!programId) return [];
  const accounts = await getConnection().getProgramAccounts(programId, {
    filters: [
      {
        memcmp: {
          offset: 0,
          bytes: (await import("bs58")).default.encode(
            anchorDiscriminator("account", "Verdict")
          ),
        },
      },
    ],
  });
  return accounts
    .map((a) => decodeVerdict(a.pubkey, a.account.data))
    .sort((a, b) => b.index - a.index);
}
