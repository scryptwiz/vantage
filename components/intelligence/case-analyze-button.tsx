"use client";

import { useEffect, useMemo, useState } from "react";
import {
  LedgerBadge,
  type LedgerInfo,
} from "@/components/intelligence/ledger-badge";
import { cn } from "@/lib/utils";

type LiveImpactResult = {
  direction: string;
  confidence: number;
  reason: string;
  trade_hint: string | null;
  similarity?: number;
  news_id: string;
  news_headline: string;
  news_url: string | null;
  news_platform?: string;
};

type WikiBackground = {
  title: string;
  url: string;
  extract: string;
  thumbnail?: string | null;
};

type VerdictAnalysis = {
  catalysts: string;
  market_reaction: string;
  counterthesis: string;
  resolution_risk: string;
  evidence_quality: string;
};

type MarketVerdict = {
  stance: "lean_yes" | "lean_no" | "stay_away" | string;
  confidence: number;
  summary: string;
  drivers?: string[];
  analysis?: VerdictAnalysis;
};

type CachedAnalyze = {
  impacts: LiveImpactResult[];
  background: WikiBackground[];
  verdict: MarketVerdict | null;
  ledger?: LedgerInfo | null;
  message: string | null;
  thinEvidence?: boolean;
};

function cacheKey(marketId: string, eventSlug?: string | null) {
  return `vantage:analyze:v3:${marketId}:${eventSlug?.trim() || ""}`;
}

const ANALYSIS_ROWS: Array<[keyof VerdictAnalysis, string]> = [
  ["catalysts", "Key catalysts"],
  ["market_reaction", "Market reaction"],
  ["counterthesis", "Counterthesis"],
  ["resolution_risk", "Resolution risk"],
  ["evidence_quality", "Evidence quality"],
];

function IntelligenceTable({ analysis }: { analysis: VerdictAnalysis }) {
  return (
    <section className="border border-border bg-card/40">
      <h3 className="border-b border-border px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-signal">
        Market intelligence
      </h3>
      <dl className="divide-y divide-border">
        {ANALYSIS_ROWS.map(([key, label]) => (
          <div key={key} className="grid grid-cols-[7.5rem_1fr] gap-3 px-3 py-2">
            <dt className="text-xs font-semibold tracking-tight">{label}</dt>
            <dd className="text-xs leading-relaxed text-muted-foreground">
              {analysis[key]}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function stanceStyle(
  stance: string,
  yesLabel = "Yes",
  noLabel = "No"
) {
  if (stance === "lean_yes") {
    return {
      label: `Lean ${yesLabel}`,
      className: "border-up/50 bg-up/15 text-up",
    };
  }
  if (stance === "lean_no") {
    return {
      label: `Lean ${noLabel}`,
      className: "border-down/50 bg-down/15 text-down",
    };
  }
  return {
    label: "Stay away",
    className: "border-border bg-muted/60 text-muted-foreground",
  };
}

function userFacingMessage(opts: {
  linked: number;
  hasBackground: boolean;
  thinEvidence?: boolean;
  serverMessage?: string | null;
}): string {
  if (opts.linked > 0) {
    return opts.linked === 1
      ? "Found 1 related headline."
      : `Found ${opts.linked} related headlines.`;
  }
  if (opts.hasBackground) {
    return opts.thinEvidence
      ? "Background found, but not enough related news to lean."
      : "Background found; no related news yet.";
  }
  if (opts.serverMessage?.trim()) {
    // Never surface provider / infra strings if an older API replied with one
    const blocked =
      /gemini|ollama|heuristic|provider|vercel|serverless|llm|model|scored|planned/i.test(
        opts.serverMessage
      );
    if (!blocked) return opts.serverMessage;
  }
  return "No related news or background found.";
}

export function CaseAnalyzeButton({
  marketId,
  eventSlug,
  yesLabel = "Yes",
  noLabel = "No",
}: {
  marketId: string;
  eventSlug?: string | null;
  yesLabel?: string;
  noLabel?: string;
}) {
  const key = useMemo(() => cacheKey(marketId, eventSlug), [marketId, eventSlug]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [impacts, setImpacts] = useState<LiveImpactResult[]>([]);
  const [background, setBackground] = useState<WikiBackground[]>([]);
  const [verdict, setVerdict] = useState<MarketVerdict | null>(null);
  const [ledger, setLedger] = useState<LedgerInfo | null>(null);
  const [thinEvidence, setThinEvidence] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return;
      const cached = JSON.parse(raw) as CachedAnalyze;
      setImpacts(cached.impacts ?? []);
      setBackground(cached.background ?? []);
      setVerdict(cached.verdict ?? null);
      setLedger(cached.ledger ?? null);
      setMessage(cached.message ?? null);
      setThinEvidence(Boolean(cached.thinEvidence));
    } catch {
      /* ignore corrupt cache */
    }
  }, [key]);

  async function analyze() {
    setBusy(true);
    setMessage(null);
    try {
      const qs = eventSlug?.trim()
        ? `?event=${encodeURIComponent(eventSlug.trim())}`
        : "";
      const res = await fetch(
        `/api/intelligence/${encodeURIComponent(marketId)}/analyze${qs}`,
        { method: "POST" }
      );
      const raw = await res.text();
      let data: {
        ok?: boolean;
        linked?: number;
        error?: string;
        message?: string;
        impacts?: LiveImpactResult[];
        background?: WikiBackground[];
        verdict?: MarketVerdict;
        ledger?: LedgerInfo | null;
        thin_evidence?: boolean;
      } = {};
      try {
        data = raw ? (JSON.parse(raw) as typeof data) : {};
      } catch {
        if (res.status === 504 || res.status === 408) {
          setMessage("Analysis timed out. Please try again in a moment.");
          return;
        }
        setMessage("Analysis failed. Please try again.");
        return;
      }
      if (!res.ok || !data.ok) {
        const err = data.error ?? "";
        const safe =
          err &&
          !/gemini|ollama|api.?key|provider|heuristic|model/i.test(err)
            ? err
            : res.status === 504
              ? "Analysis timed out. Please try again in a moment."
              : "Analysis failed. Please try again.";
        setMessage(safe);
        return;
      }
      const nextImpacts = Array.isArray(data.impacts) ? data.impacts : [];
      const nextBackground = Array.isArray(data.background)
        ? data.background
        : [];
      const nextVerdict = data.verdict ?? null;
      const nextLedger = data.ledger ?? null;
      const nextThin = Boolean(data.thin_evidence);
      const nextMessage = userFacingMessage({
        linked: nextImpacts.length || data.linked || 0,
        hasBackground: nextBackground.length > 0,
        thinEvidence: nextThin,
        serverMessage: data.message,
      });

      setImpacts(nextImpacts);
      setBackground(nextBackground);
      setVerdict(nextVerdict);
      setLedger(nextLedger);
      setThinEvidence(nextThin);
      setMessage(nextMessage);

      try {
        const payload: CachedAnalyze = {
          impacts: nextImpacts,
          background: nextBackground,
          verdict: nextVerdict,
          ledger: nextLedger,
          message: nextMessage,
          thinEvidence: nextThin,
        };
        sessionStorage.setItem(key, JSON.stringify(payload));
      } catch {
        /* quota */
      }
    } catch {
      setMessage("Analysis failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const stance = verdict
    ? stanceStyle(verdict.stance, yesLabel, noLabel)
    : null;
  const hasResults = Boolean(verdict || background.length || impacts.length);
  const drivers = verdict?.drivers?.filter(Boolean) ?? [];
  const confPct = verdict
    ? Math.round(Math.min(1, Math.max(0, verdict.confidence)) * 100)
    : 0;

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex flex-col items-start gap-1.5">
        <button
          type="button"
          onClick={analyze}
          disabled={busy}
          className="bg-signal px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-signal-foreground transition-opacity disabled:opacity-50"
        >
          {busy ? "Analyzing…" : "Analyze news impact"}
        </button>
        {message ? (
          <p className="font-mono text-[11px] text-muted-foreground">
            {message}
          </p>
        ) : null}
      </div>

      {verdict && stance ? (
        <div className={cn("border px-3 py-3", stance.className)}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <p className="font-mono text-xs uppercase tracking-wide">
              {stance.label}
            </p>
            <p className="font-mono text-[11px] opacity-90">{confPct}% conf</p>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden bg-background/40">
            <div
              className="h-full bg-current transition-[width] duration-500"
              style={{ width: `${confPct}%` }}
            />
          </div>
          <p className="mt-2.5 text-sm leading-relaxed text-foreground">
            {verdict.summary}
          </p>
          {drivers.length > 0 ? (
            <ul className="mt-2 space-y-0.5 border-t border-current/20 pt-2">
              {drivers.map((d) => (
                <li
                  key={d}
                  className="font-mono text-[10px] leading-snug opacity-90"
                >
                  · {d}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-2 font-mono text-[10px] uppercase tracking-wide opacity-70">
            Informational only — not financial advice
          </p>
        </div>
      ) : null}

      {verdict && ledger ? <LedgerBadge ledger={ledger} /> : null}

      {verdict?.analysis ? <IntelligenceTable analysis={verdict.analysis} /> : null}

      {background.length > 0 ? (
        <section className="border border-border bg-card/40">
          <h3 className="border-b border-border px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            Background
          </h3>
          <ul className="divide-y divide-border">
            {background.map((page) => (
              <li key={page.url}>
                <a
                  href={page.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block px-3 py-2.5 transition-colors hover:bg-muted/40"
                >
                  <p className="text-sm font-medium tracking-tight">
                    {page.title}
                  </p>
                  <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                    {page.extract}
                  </p>
                  <p className="mt-1 font-mono text-[10px] uppercase tracking-wide text-signal">
                    Source →
                  </p>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {impacts.length > 0 ? (
        <section className="border border-border bg-card/40">
          <h3 className="border-b border-border px-3 py-2 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            Related news
          </h3>
          <ul className="divide-y divide-border">
            {impacts.map((impact) => {
              const lean =
                impact.direction === "yes"
                  ? {
                      label: `${yesLabel} lean`,
                      className: "text-up border-up/40 bg-up/10",
                    }
                  : impact.direction === "no"
                    ? {
                        label: `${noLabel} lean`,
                        className: "text-down border-down/40 bg-down/10",
                      }
                    : {
                        label: "Unclear",
                        className:
                          "text-muted-foreground border-border bg-muted/50",
                      };
              const body = (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide",
                        lean.className
                      )}
                    >
                      {lean.label}
                    </span>
                    {impact.trade_hint ? (
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {impact.trade_hint}
                      </span>
                    ) : null}
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {Math.round(impact.confidence * 100)}% conf
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-medium tracking-tight">
                    {impact.news_headline}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {impact.reason}
                  </p>
                </>
              );
              return (
                <li key={impact.news_id} className="px-3 py-2.5">
                  {impact.news_url ? (
                    <a
                      href={impact.news_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block transition-colors hover:bg-muted/20"
                    >
                      {body}
                    </a>
                  ) : (
                    <div>{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {hasResults && impacts.length === 0 && verdict?.stance === "stay_away" ? (
        <p className="text-xs text-muted-foreground">
          {thinEvidence
            ? "Not enough related news to lean on this market yet."
            : "Not enough related news to justify a directional lean."}
        </p>
      ) : null}
    </div>
  );
}
