"use client";

import { useEffect, useMemo, useState } from "react";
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

type MarketVerdict = {
  stance: "lean_yes" | "lean_no" | "stay_away" | string;
  confidence: number;
  summary: string;
  drivers?: string[];
};

type EvidencePlanResult = {
  market_kind?: string;
  evidence_mode?: string;
  news_queries?: string[];
  wiki_entities?: string[];
  recency_days?: number;
  rationale?: string;
  provider?: string;
};

type CachedAnalyze = {
  impacts: LiveImpactResult[];
  background: WikiBackground[];
  verdict: MarketVerdict | null;
  plan: EvidencePlanResult | null;
  message: string | null;
  provider?: string | null;
};

function cacheKey(marketId: string, eventSlug?: string | null) {
  return `vantage:analyze:${marketId}:${eventSlug?.trim() || ""}`;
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
  const [provider, setProvider] = useState<string | null>(null);
  const [impacts, setImpacts] = useState<LiveImpactResult[]>([]);
  const [background, setBackground] = useState<WikiBackground[]>([]);
  const [verdict, setVerdict] = useState<MarketVerdict | null>(null);
  const [plan, setPlan] = useState<EvidencePlanResult | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return;
      const cached = JSON.parse(raw) as CachedAnalyze;
      setImpacts(cached.impacts ?? []);
      setBackground(cached.background ?? []);
      setVerdict(cached.verdict ?? null);
      setPlan(cached.plan ?? null);
      setMessage(cached.message ?? null);
      setProvider(cached.provider ?? null);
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
        scored?: number;
        error?: string;
        message?: string;
        impacts?: LiveImpactResult[];
        background?: WikiBackground[];
        verdict?: MarketVerdict;
        plan?: EvidencePlanResult;
        provider?: string;
      } = {};
      try {
        data = raw ? (JSON.parse(raw) as typeof data) : {};
      } catch {
        if (res.status === 504 || res.status === 408) {
          setMessage(
            "Analyze timed out (504). Use a Vercel plan with ≥60s serverless duration."
          );
          return;
        }
        setMessage(`Analyze failed (${res.status || "network"})`);
        return;
      }
      if (!res.ok || !data.ok) {
        setMessage(
          data.error ??
            (res.status === 504
              ? "Analyze timed out on the host (504)."
              : "Analyze failed")
        );
        return;
      }
      const nextImpacts = Array.isArray(data.impacts) ? data.impacts : [];
      const nextBackground = Array.isArray(data.background)
        ? data.background
        : [];
      const nextVerdict = data.verdict ?? null;
      const nextPlan = data.plan ?? null;
      const nextProvider =
        data.provider ?? data.plan?.provider ?? null;
      const nextMessage =
        data.message ??
        `Scored ${data.scored ?? 0} · linked ${data.linked ?? 0}`;

      setImpacts(nextImpacts);
      setBackground(nextBackground);
      setVerdict(nextVerdict);
      setPlan(nextPlan);
      setProvider(nextProvider);
      setMessage(nextMessage);

      try {
        const payload: CachedAnalyze = {
          impacts: nextImpacts,
          background: nextBackground,
          verdict: nextVerdict,
          plan: nextPlan,
          message: nextMessage,
          provider: nextProvider,
        };
        sessionStorage.setItem(key, JSON.stringify(payload));
      } catch {
        /* quota */
      }
    } catch {
      setMessage("Analyze failed");
    } finally {
      setBusy(false);
    }
  }

  const stance = verdict
    ? stanceStyle(verdict.stance, yesLabel, noLabel)
    : null;
  const hasResults = Boolean(verdict || background.length || impacts.length);
  const queries = plan?.news_queries?.filter(Boolean) ?? [];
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
            {provider ? ` · ${provider}` : ""}
          </p>
        ) : null}
      </div>

      {queries.length > 0 ? (
        <section className="border border-border bg-card/50 px-3 py-2.5">
          <h3 className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            Searched
            {plan?.market_kind ? ` · ${plan.market_kind}` : ""}
            {plan?.evidence_mode ? ` · ${plan.evidence_mode}` : ""}
          </h3>
          <ul className="mt-1.5 flex flex-col gap-0.5">
            {queries.map((q) => (
              <li
                key={q}
                className="font-mono text-[11px] text-muted-foreground"
              >
                “{q}”
              </li>
            ))}
          </ul>
          {plan?.rationale ? (
            <p className="mt-1.5 text-xs text-muted-foreground">{plan.rationale}</p>
          ) : null}
        </section>
      ) : null}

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
                    Wikipedia →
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
          {plan?.evidence_mode === "thin" ||
          plan?.evidence_mode === "form_and_news"
            ? "This market may need match/form data beyond headlines — not enough news catalysts to lean."
            : "Not enough related news to justify a directional lean."}
        </p>
      ) : null}
    </div>
  );
}
