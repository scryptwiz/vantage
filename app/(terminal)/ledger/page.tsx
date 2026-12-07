import Link from "next/link";
import { listVerdictRecords, type VerdictRecordRow } from "@/lib/ledger-records";
import { getAuthority } from "@/lib/solana/authority";
import { explorerAccountUrl, explorerTxUrl } from "@/lib/solana/connection";
import { fetchTracker, ledgerMode, ledgerProgramId } from "@/lib/solana/ledger";
import { cn } from "@/lib/utils";
import { caseHref, listMirroredMarkets, predictHref } from "@/lib/venues";

export const metadata = { title: "Verdict Ledger · Vantage" };
export const dynamic = "force-dynamic";

const STANCE_LABEL: Record<string, string> = {
  lean_yes: "Lean YES",
  lean_no: "Lean NO",
  stay_away: "Stay away",
};

function short(s: string, n = 4) {
  return `${s.slice(0, n)}…${s.slice(-n)}`;
}

function pct(v: number | null) {
  return v == null ? "—" : `${Math.round(v * 100)}%`;
}

/** Probability the call assigned to YES (null for stay_away). */
function pYes(r: VerdictRecordRow): number | null {
  if (r.stance === "lean_yes") return Number(r.confidence);
  if (r.stance === "lean_no") return 1 - Number(r.confidence);
  return null;
}

function computeStats(rows: VerdictRecordRow[]) {
  const resolved = rows.filter((r) => r.resolved && r.outcome);
  const scored = resolved.filter((r) => r.stance !== "stay_away");
  const correct = scored.filter((r) => r.correct).length;
  const brier = scored.length
    ? scored.reduce((s, r) => s + Number(r.brier ?? 0), 0) / scored.length
    : null;
  const marketScored = scored.filter((r) => r.yes_price != null);
  const marketBrier = marketScored.length
    ? marketScored.reduce((s, r) => {
        const o = r.outcome === "yes" ? 1 : 0;
        return s + (Number(r.yes_price) - o) ** 2;
      }, 0) / marketScored.length
    : null;

  const buckets = [
    [0.5, 0.6],
    [0.6, 0.7],
    [0.7, 0.8],
    [0.8, 0.9],
    [0.9, 1.01],
  ].map(([lo, hi]) => {
    const inBucket = scored.filter((r) => {
      const c = Number(r.confidence);
      return c >= lo! && c < hi!;
    });
    const hits = inBucket.filter((r) => r.correct).length;
    return {
      label: `${Math.round(lo! * 100)}–${Math.min(100, Math.round(hi! * 100))}%`,
      n: inBucket.length,
      hitRate: inBucket.length ? hits / inBucket.length : null,
      expected: (lo! + Math.min(hi!, 1)) / 2,
    };
  });

  return {
    total: rows.length,
    resolved: resolved.length,
    scored: scored.length,
    accuracy: scored.length ? correct / scored.length : null,
    brier,
    marketBrier,
    buckets,
  };
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border border-border bg-card/40 px-3 py-2.5">
      <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-xl tabular-nums">{value}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export default async function LedgerPage() {
  const [rows, mirrors, tracker] = await Promise.all([
    listVerdictRecords(200),
    listMirroredMarkets(),
    fetchTracker().catch(() => null),
  ]);
  const stats = computeStats(rows);
  const mode = ledgerMode();
  const programId = ledgerProgramId();
  const authority = getAuthority()?.publicKey.toBase58() ?? process.env.LEDGER_AUTHORITY_PUBKEY ?? null;

  return (
    <div className="flex flex-col">
      <div className="border-b border-border px-4 py-4 md:px-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Verdict Ledger</h1>
            <p className="text-xs text-muted-foreground">
              Every AI call is hashed and committed to Solana before the outcome is known, then
              scored when the market resolves. No edits, no deletions.
            </p>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
            {mode === "program" && programId ? (
              <a
                href={explorerAccountUrl(programId.toBase58())}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-signal"
              >
                Program {short(programId.toBase58())} ↗
              </a>
            ) : (
              "Seed-account commitments"
            )}
            {authority ? (
              <>
                {" · "}
                <a
                  href={explorerAccountUrl(authority)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-signal"
                >
                  Authority {short(authority)} ↗
                </a>
              </>
            ) : null}
            {" · devnet"}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-4 px-4 py-4 md:px-6">
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Stat
            label="Calls committed"
            value={String(tracker?.total ?? stats.total)}
            hint={tracker ? "Read from the onchain tracker" : undefined}
          />
          <Stat label="Resolved" value={String(tracker?.resolved ?? stats.resolved)} />
          <Stat
            label="Accuracy"
            value={pct(tracker && tracker.scored ? tracker.correct / tracker.scored : stats.accuracy)}
            hint={`${tracker?.scored ?? stats.scored} directional calls scored`}
          />
          <Stat
            label="Brier score"
            value={
              tracker && tracker.scored
                ? (tracker.brierSumBps / tracker.scored / 10_000).toFixed(3)
                : stats.brier != null
                  ? stats.brier.toFixed(3)
                  : "—"
            }
            hint="Lower is better · 0.25 = coin flip"
          />
          <Stat
            label="Market Brier"
            value={stats.marketBrier != null ? stats.marketBrier.toFixed(3) : "—"}
            hint="Market price at call time, same calls"
          />
        </section>

        <section className="border border-border bg-card/40">
          <h2 className="border-b border-border px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-signal">
            Calibration
          </h2>
          <div className="grid grid-cols-5 gap-2 px-3 py-3">
            {stats.buckets.map((b) => (
              <div key={b.label} className="flex flex-col items-center gap-1.5">
                <div className="relative flex h-28 w-full items-end justify-center bg-muted/30">
                  <div
                    className="absolute left-0 right-0 border-t border-dashed border-muted-foreground/50"
                    style={{ bottom: `${b.expected * 100}%` }}
                    aria-hidden
                  />
                  <div
                    className="w-3/5 bg-signal/70"
                    style={{ height: `${(b.hitRate ?? 0) * 100}%` }}
                  />
                </div>
                <p className="font-mono text-[10px] text-muted-foreground">{b.label}</p>
                <p className="font-mono text-[10px] tabular-nums">
                  {b.n ? `${pct(b.hitRate)} · n=${b.n}` : "n=0"}
                </p>
              </div>
            ))}
          </div>
          <p className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
            Bars show how often calls at each confidence level were right; the dashed line is
            where a perfectly calibrated model would sit.
          </p>
        </section>

        <section className="border border-border bg-card/40">
          <h2 className="border-b border-border px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-signal">
            Calls
          </h2>
          {rows.length === 0 ? (
            <p className="px-3 py-6 text-xs text-muted-foreground">
              No calls committed yet. Run Analyze on any market to commit the first one.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[52rem] text-xs">
                <thead>
                  <tr className="border-b border-border font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                    <th className="px-3 py-2 text-left font-normal">Committed</th>
                    <th className="px-3 py-2 text-left font-normal">Market</th>
                    <th className="px-3 py-2 text-left font-normal">Call</th>
                    <th className="px-3 py-2 text-right font-normal">Price then</th>
                    <th className="px-3 py-2 text-left font-normal">Outcome</th>
                    <th className="px-3 py-2 text-right font-normal">Brier</th>
                    <th className="px-3 py-2 text-left font-normal">Onchain</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b border-border last:border-b-0">
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px] text-muted-foreground">
                        {new Date(r.created_at).toLocaleString(undefined, {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="max-w-[22rem] px-3 py-2">
                        <Link
                          href={caseHref(r.condition_id, r.event_slug)}
                          className="line-clamp-2 font-medium tracking-tight hover:text-signal"
                        >
                          {r.headline}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px]">
                        <span
                          className={cn(
                            r.stance === "lean_yes" && "text-up",
                            r.stance === "lean_no" && "text-down",
                            r.stance === "stay_away" && "text-muted-foreground"
                          )}
                        >
                          {STANCE_LABEL[r.stance] ?? r.stance}
                        </span>{" "}
                        <span className="text-muted-foreground">{pct(Number(r.confidence))}</span>
                        {pYes(r) != null ? (
                          <span className="block text-[10px] text-muted-foreground">
                            P(yes) {pct(pYes(r))}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {r.yes_price != null ? `${(Number(r.yes_price) * 100).toFixed(0)}¢` : "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px]">
                        {r.resolved && r.outcome ? (
                          <>
                            {r.outcome.toUpperCase()}{" "}
                            {r.correct == null ? (
                              <span className="text-muted-foreground">· unscored</span>
                            ) : r.correct ? (
                              <span className="text-up">· right</span>
                            ) : (
                              <span className="text-down">· wrong</span>
                            )}
                          </>
                        ) : (
                          <span className="text-muted-foreground">Open</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">
                        {r.brier != null ? Number(r.brier).toFixed(3) : "—"}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px]">
                        <a
                          href={explorerTxUrl(r.signature)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-signal hover:underline"
                        >
                          commit ↗
                        </a>
                        {r.resolve_signature ? (
                          <>
                            {" · "}
                            <a
                              href={explorerTxUrl(r.resolve_signature)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-signal hover:underline"
                            >
                              resolve ↗
                            </a>
                          </>
                        ) : null}
                        <span className="block text-[10px] text-muted-foreground">
                          sha256 {r.evidence_hash.slice(0, 10)}…
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="border border-border bg-card/40">
          <h2 className="border-b border-border px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-signal">
            Markets launched on Solana
          </h2>
          {mirrors.length === 0 ? (
            <p className="px-3 py-6 text-xs text-muted-foreground">
              No mirrored markets yet. Use “Launch on Solana” from any market page.
            </p>
          ) : (
            <ul>
              {mirrors.map((m) => (
                <li
                  key={m.market_pda}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-3 py-2 last:border-b-0"
                >
                  <div className="min-w-0">
                    <Link
                      href={predictHref(m.market_pda)}
                      className="block truncate text-sm font-medium tracking-tight hover:text-signal"
                    >
                      {m.headline}
                    </Link>
                    <p className="font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
                      Seeded at {(m.initial_price_bps / 100).toFixed(0)}¢ ·{" "}
                      {m.resolved ? `resolved ${m.outcome?.toUpperCase() ?? ""}` : `ends ${new Date(m.end_at).toLocaleDateString()}`}
                      {" · "}
                      <Link href={caseHref(m.condition_id, m.event_slug)} className="text-signal hover:underline">
                        Polymarket case
                      </Link>
                    </p>
                  </div>
                  <a
                    href={explorerTxUrl(m.signature)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-[11px] text-signal hover:underline"
                  >
                    launch tx ↗
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
