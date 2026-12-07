"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export type LedgerInfo = {
  mode: "program" | "memo";
  signature: string;
  explorerUrl: string;
  pda: string | null;
  evidenceHash: string;
  evidence: string;
  committedAt: string;
  reused: boolean;
};

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function short(s: string, n = 6) {
  return s.length > n * 2 + 1 ? `${s.slice(0, n)}…${s.slice(-n)}` : s;
}

export function LedgerBadge({ ledger }: { ledger: LedgerInfo }) {
  const [open, setOpen] = useState(false);
  const [check, setCheck] = useState<"idle" | "ok" | "mismatch">("idle");

  async function verify() {
    setOpen(true);
    const hash = await sha256Hex(ledger.evidence);
    setCheck(hash === ledger.evidenceHash ? "ok" : "mismatch");
  }

  const when = new Date(ledger.committedAt);

  return (
    <section className="border border-signal/40 bg-signal/5 px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wide text-signal">
          <span className="size-1.5 rounded-full bg-signal" aria-hidden />
          Committed on Solana
        </p>
        <p className="font-mono text-[10px] text-muted-foreground">
          {Number.isNaN(when.getTime()) ? "" : when.toLocaleString()}
          {ledger.reused ? " · earlier call" : ""}
        </p>
      </div>
      <dl className="mt-2 grid grid-cols-[6.5rem_1fr] gap-y-1 font-mono text-[10px]">
        <dt className="text-muted-foreground">Transaction</dt>
        <dd>
          <a
            href={ledger.explorerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-foreground underline decoration-signal/50 underline-offset-2 hover:text-signal"
          >
            {short(ledger.signature, 8)} ↗
          </a>
        </dd>
        <dt className="text-muted-foreground">Evidence hash</dt>
        <dd className="text-foreground">{short(ledger.evidenceHash, 10)}</dd>
        <dt className="text-muted-foreground">Record</dt>
        <dd className="text-foreground">
          {ledger.mode === "program"
            ? `Verdict ledger account ${ledger.pda ? short(ledger.pda) : ""}`
            : ledger.pda
              ? `Seed commitment ${short(ledger.pda)} · devnet`
              : "Onchain commitment · devnet"}
        </dd>
      </dl>
      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          onClick={() => (open ? setOpen(false) : void verify())}
          className="font-mono text-[10px] uppercase tracking-wide text-signal hover:underline"
        >
          {open ? "Hide evidence" : "Verify"}
        </button>
        {check !== "idle" ? (
          <span
            className={cn(
              "font-mono text-[10px] uppercase tracking-wide",
              check === "ok" ? "text-up" : "text-down"
            )}
          >
            {check === "ok" ? "Evidence matches the committed hash" : "Hash mismatch"}
          </span>
        ) : null}
      </div>
      {open ? (
        <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all border border-border bg-background/60 p-2 font-mono text-[10px] leading-snug text-muted-foreground">
          {ledger.evidence}
        </pre>
      ) : null}
    </section>
  );
}
