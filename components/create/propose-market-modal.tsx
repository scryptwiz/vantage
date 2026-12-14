"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { CreateGapCandidate } from "@/components/create/types";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import {
  TARGET_VENUE_LABELS,
  type TargetVenue,
} from "@/lib/proposed-markets";
import { getWalletProofHeaders } from "@/lib/solana/wallet-proof-client";

const VENUE_OPTIONS: TargetVenue[] = [
  "unspecified",
  "polymarket",
  "jupiter",
  "kash",
  "world",
  "predict",
];

export function ProposeMarketModal({
  open,
  onOpenChange,
  gap,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  gap: CreateGapCandidate | null;
}) {
  const router = useRouter();
  const { publicKey, signMessage } = useWallet();
  const { setVisible } = useWalletModal();
  const [question, setQuestion] = useState("");
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [targetVenue, setTargetVenue] = useState<TargetVenue>("unspecified");
  const [endAt, setEndAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !gap) return;
    setQuestion(gap.suggestedQuestion);
    setResolutionNotes(
      `Resolves from primary sources covering: ${gap.headline}`
    );
    setTargetVenue("unspecified");
    setEndAt("");
    setError(null);
    setSavedId(null);
  }, [open, gap]);

  async function save() {
    if (!publicKey) {
      setVisible(true);
      setError("Connect a wallet so this market shows under My markets");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const proof = await getWalletProofHeaders(
        publicKey.toBase58(),
        signMessage ?? undefined
      );
      const res = await fetch("/api/markets/propose", {
        method: "POST",
        headers: { "content-type": "application/json", ...proof },
        body: JSON.stringify({
          question,
          resolutionNotes,
          targetVenue,
          wallet: publicKey.toBase58(),
          endAt: endAt ? new Date(endAt).toISOString() : null,
          sourceNewsId: gap?.newsId ?? null,
          sourceHeadline: gap?.headline ?? null,
          sourceUrl: gap?.url ?? null,
          sourcePlatform: gap?.source ?? null,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        market?: { id: string };
      };
      if (!res.ok || !data.ok || !data.market) {
        setError(data.error ?? "Could not save market");
        return;
      }
      setSavedId(data.market.id);
      router.refresh();
    } catch {
      setError("Could not save market");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setError(null);
          setSavedId(null);
        }
        onOpenChange(next);
      }}
    >
      <DialogPopup>
        {gap ? (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-wide text-signal">
                  Create market · news gap
                </p>
                <DialogTitle className="mt-1 text-base font-semibold tracking-tight">
                  Draft a market from Radar
                </DialogTitle>
                <DialogDescription className="mt-1 text-xs text-muted-foreground">
                  This headline is not covered by an existing board market. Stage
                  a contract now; pick where to push it when you scale.
                </DialogDescription>
              </div>
              <DialogClose
                className="shrink-0 px-2 py-1 font-mono text-[10px] uppercase tracking-wide text-muted-foreground hover:text-foreground"
                aria-label="Close"
              >
                Close
              </DialogClose>
            </div>

            <div className="space-y-4 px-4 py-4">
              <div className="border border-border bg-muted/20 px-3 py-2">
                <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                  {gap.source} · source
                </p>
                {gap.url ? (
                  <a
                    href={gap.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 block text-sm hover:text-signal"
                  >
                    {gap.headline}
                  </a>
                ) : (
                  <p className="mt-1 text-sm">{gap.headline}</p>
                )}
              </div>

              <label className="block space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                  Market question
                </span>
                <textarea
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  rows={3}
                  className="w-full border border-border bg-background px-3 py-2 text-sm outline-none focus:border-signal/60"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                  Resolution notes
                </span>
                <textarea
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  rows={3}
                  className="w-full border border-border bg-background px-3 py-2 text-sm outline-none focus:border-signal/60"
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                    Target venue
                  </span>
                  <select
                    value={targetVenue}
                    onChange={(e) =>
                      setTargetVenue(e.target.value as TargetVenue)
                    }
                    className="h-9 w-full border border-border bg-background px-2 text-sm outline-none focus:border-signal/60"
                  >
                    {VENUE_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {TARGET_VENUE_LABELS[v]}
                        {v === "world" ? " (planned)" : v === "kash" ? " (stage)" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                    End date (optional)
                  </span>
                  <DateInput
                    value={endAt}
                    onChange={setEndAt}
                    className="h-9 max-w-none border-border bg-background"
                  />
                </label>
              </div>

              <p className="font-mono text-[11px] text-muted-foreground">
                Venue is a staging preference — push Polymarket, Jupiter, Kash,
                World, or elsewhere when those rails are ready.
              </p>

              {error ? (
                <p className="border border-down/40 bg-down/10 px-3 py-2 text-sm text-down">
                  {error}
                </p>
              ) : null}

              {savedId ? (
                <div className="border border-signal/40 bg-signal/10 px-3 py-3">
                  <p className="font-mono text-[11px] uppercase tracking-wide text-signal">
                    Saved to My markets
                  </p>
                  <Link
                    href="/my-markets"
                    className="mt-2 inline-block bg-signal px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-signal-foreground hover:opacity-90"
                    onClick={() => onOpenChange(false)}
                  >
                    Open My markets →
                  </Link>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-4 py-3">
              {!savedId ? (
                <button
                  type="button"
                  onClick={save}
                  disabled={busy || question.trim().length < 8}
                  className="bg-signal px-4 py-2 font-mono text-[11px] uppercase tracking-wide text-signal-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {busy ? "Saving…" : "Create market"}
                </button>
              ) : (
                <DialogClose className="border border-border px-4 py-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground hover:text-foreground">
                  Done
                </DialogClose>
              )}
            </div>
          </>
        ) : null}
      </DialogPopup>
    </Dialog>
  );
}
