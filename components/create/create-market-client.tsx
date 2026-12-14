"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DateInput } from "@/components/ui/date-input";
import { VenueLogo, VENUE_NAMES } from "@/components/venues/venue-logo";
import {
  TARGET_VENUE_LABELS,
  type TargetVenue,
} from "@/lib/proposed-markets";
import { getWalletProofHeaders } from "@/lib/solana/wallet-proof-client";
import type { TerminalVenue } from "@/types/market";
import { cn } from "@/lib/utils";

type VenueOption = {
  id: Exclude<TargetVenue, "unspecified" | "polymarket" | "jupiter">;
  status: "live" | "proposed" | "planned";
  /** No create API / not wired yet. */
  disabled?: boolean;
  disabledReason?: string;
};

/** Polymarket + Jupiter omitted: no public create-market API. */
const PUBLISH_VENUES: VenueOption[] = [
  { id: "predict", status: "live" },
  { id: "kash", status: "live" },
  {
    id: "world",
    status: "planned",
    disabled: true,
    disabledReason: "Create API not available yet",
  },
];

function defaultDeadlineIso(): string {
  const d = new Date();
  d.setMonth(d.getMonth() + 6);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDeadlineLabel(dateValue: string): string {
  if (!dateValue) return "Set a deadline";
  const ms = Date.parse(`${dateValue}T23:59:00.000Z`);
  if (!Number.isFinite(ms)) return dateValue;
  return (
    new Intl.DateTimeFormat("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(ms) + ", 23:59 UTC"
  );
}

export function CreateMarketClient({
  initialQuestion,
}: {
  initialQuestion?: string;
} = {}) {
  const router = useRouter();
  const { publicKey, signMessage } = useWallet();
  const { setVisible } = useWalletModal();
  const [question, setQuestion] = useState(initialQuestion?.trim() ?? "");
  const [resolution, setResolution] = useState(
    initialQuestion
      ? "Resolves from primary reporting on the linked story."
      : ""
  );
  const [deadline, setDeadline] = useState(defaultDeadlineIso);
  const [venue, setVenue] = useState<"predict" | "kash" | "world">("predict");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<{
    id: string;
    venue: "predict" | "kash" | "world";
    next?: string;
    marketPda?: string | null;
    explorerUrl?: string;
    kashUrl?: string | null;
  } | null>(null);

  const venueMeta = PUBLISH_VENUES.find((v) => v.id === venue)!;
  const venueLabel = TARGET_VENUE_LABELS[venue];
  const canSubmit =
    Boolean(publicKey) &&
    question.trim().length >= 8 &&
    resolution.trim().length >= 4 &&
    !venueMeta.disabled;

  async function publish() {
    if (venueMeta.disabled) return;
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
          resolutionNotes: resolution,
          targetVenue: venue,
          wallet: publicKey.toBase58(),
          endAt: deadline
            ? new Date(`${deadline}T23:59:00.000Z`).toISOString()
            : null,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        next?: string;
        explorerUrl?: string;
        kashUrl?: string | null;
        market?: { id: string; market_pda?: string | null };
      };
      if (!res.ok || !data.ok || !data.market) {
        setError(data.error ?? "Could not save market");
        return;
      }
      setSaved({
        id: data.market.id,
        venue,
        next: data.next,
        marketPda: data.market.market_pda,
        explorerUrl: data.explorerUrl,
        kashUrl: data.kashUrl,
      });
      router.refresh();
    } catch {
      setError("Could not save market");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setQuestion("");
    setResolution("");
    setDeadline(defaultDeadlineIso());
    setVenue("predict");
    setError(null);
    setSaved(null);
  }

  return (
    <div className="flex flex-col px-4 py-4 md:px-6">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.85fr)]">
        <section className="border border-border bg-card/40">
          <header className="border-b border-border px-4 py-3">
            <h2 className="font-mono text-[11px] uppercase tracking-wide text-signal">
              Review market draft
            </h2>
          </header>

          <div className="space-y-5 px-4 py-4">
            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                Question
              </span>
              <textarea
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                rows={3}
                placeholder="Will SpaceX announce an IPO before June 30, 2027?"
                className="w-full resize-y border border-border bg-background px-3 py-2 text-sm leading-relaxed outline-none placeholder:text-muted-foreground/60 focus:border-signal/60"
              />
            </label>

            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                Outcomes
              </p>
              <div className="mt-2 flex gap-2">
                <span className="border border-up/40 bg-up/10 px-3 py-1.5 font-mono text-xs uppercase tracking-wide text-up">
                  Yes
                </span>
                <span className="border border-down/40 bg-down/10 px-3 py-1.5 font-mono text-xs uppercase tracking-wide text-down">
                  No
                </span>
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                Deadline
              </span>
              <DateInput
                value={deadline}
                onChange={setDeadline}
                className="h-9 max-w-xs border-border bg-background"
              />
              <p className="text-sm text-muted-foreground">
                {formatDeadlineLabel(deadline)}
              </p>
            </label>

            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                Resolution
              </span>
              <textarea
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
                rows={3}
                placeholder="Official company announcement or SEC filing."
                className="w-full resize-y border border-border bg-background px-3 py-2 text-sm leading-relaxed outline-none placeholder:text-muted-foreground/60 focus:border-signal/60"
              />
            </label>

            <p className="border border-border/80 bg-muted/20 px-3 py-2 font-mono text-[11px] text-muted-foreground">
              Duplicate check: review required.
            </p>
          </div>
        </section>

        <section className="flex flex-col border border-border bg-card/40">
          <header className="border-b border-border px-4 py-3">
            <h2 className="font-mono text-[11px] uppercase tracking-wide text-signal">
              Publish with {venueLabel}
            </h2>
          </header>

          <div className="flex flex-1 flex-col gap-4 px-4 py-4">
            <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
              List on
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1">
              {PUBLISH_VENUES.map((v) => {
                const selected = venue === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={v.disabled}
                    title={v.disabledReason}
                    onClick={() => {
                      if (!v.disabled) setVenue(v.id);
                    }}
                    className={cn(
                      "flex items-center gap-2 border px-2.5 py-2 text-left transition-colors",
                      v.disabled && "cursor-not-allowed opacity-45",
                      selected && !v.disabled
                        ? "border-signal/60 bg-signal/10"
                        : "border-border",
                      !v.disabled && !selected && "hover:border-signal/40"
                    )}
                  >
                    <VenueLogo
                      venue={v.id as TerminalVenue}
                      className="size-6 rounded-[5px]"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium">
                        {VENUE_NAMES[v.id as TerminalVenue]}
                      </span>
                      <span className="block font-mono text-[9px] uppercase tracking-wide text-muted-foreground">
                        {v.disabled
                          ? v.disabledReason ?? "Unavailable"
                          : v.status}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="font-mono text-[10px] text-muted-foreground">
              Polymarket and Jupiter have no create-market API — trade-only.
            </p>

            <ol className="space-y-2 text-sm text-muted-foreground">
              <li>1. Review market rules.</li>
              <li>2. Confirm eligibility and fees.</li>
              <li>3. Continue to {venueLabel} to publish.</li>
            </ol>

            <div className="mt-auto flex flex-col items-center gap-3 pt-2">
              <VenueLogo
                venue={venue as TerminalVenue}
                className="size-14 rounded-xl"
              />
              {error ? (
                <p className="w-full border border-down/40 bg-down/10 px-3 py-2 text-sm text-down">
                  {error}
                </p>
              ) : null}
              {saved ? (
                <div className="w-full space-y-2 border border-signal/40 bg-signal/10 px-3 py-3 text-center">
                  <p className="font-mono text-[11px] uppercase tracking-wide text-signal">
                    {saved.venue === "kash"
                      ? saved.kashUrl
                        ? "Live on Kash"
                        : "Submitted to Kash"
                      : saved.marketPda
                        ? "Live on PREDICT"
                        : "Saved to My markets"}
                  </p>
                  {saved.next ? (
                    <p className="text-xs text-muted-foreground">{saved.next}</p>
                  ) : null}
                  <div className="flex flex-wrap justify-center gap-2">
                    <Link
                      href="/my-markets"
                      className="bg-signal px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-signal-foreground hover:opacity-90"
                    >
                      Open My markets →
                    </Link>
                    {saved.venue === "predict" && saved.marketPda ? (
                      <Link
                        href={`/intelligence/predict/${encodeURIComponent(saved.marketPda)}`}
                        className="border border-border px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground hover:text-foreground"
                      >
                        Trade →
                      </Link>
                    ) : null}
                    {saved.venue === "kash" && saved.marketPda ? (
                      <Link
                        href={`/intelligence/kash/${encodeURIComponent(saved.marketPda)}`}
                        className="border border-border px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground hover:text-foreground"
                      >
                        Open case →
                      </Link>
                    ) : null}
                    {saved.kashUrl ? (
                      <a
                        href={saved.kashUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="border border-border px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground hover:text-foreground"
                      >
                        Kash ↗
                      </a>
                    ) : null}
                    <button
                      type="button"
                      onClick={reset}
                      className="border border-border px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground hover:text-foreground"
                    >
                      Create another
                    </button>
                  </div>
                </div>
              ) : !publicKey ? (
                <button
                  type="button"
                  onClick={() => setVisible(true)}
                  className="w-full border border-signal px-4 py-3 font-mono text-[12px] uppercase tracking-wide text-signal hover:bg-signal/10"
                >
                  Connect wallet to publish
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void publish()}
                  disabled={busy || !canSubmit}
                  className="w-full bg-signal px-4 py-3 font-mono text-[12px] uppercase tracking-wide text-signal-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {busy
                    ? venue === "kash"
                      ? "Submitting to Kash…"
                      : venue === "predict"
                        ? "Publishing…"
                        : "Saving…"
                    : `Continue to ${venueLabel}`}
                </button>
              )}
            </div>
          </div>
        </section>
      </div>

      <p className="mt-3 font-mono text-[11px] text-muted-foreground">
        PREDICT publishes on Solana Devnet. Kash submits for review on mainnet
        (seed fee from your Kash balance when approved). World is planned.
      </p>
    </div>
  );
}
