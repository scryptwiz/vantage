"use client";

import { useState } from "react";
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
};

type EvidencePlanResult = {
  market_kind?: string;
  evidence_mode?: string;
  news_queries?: string[];
  wiki_entities?: string[];
  recency_days?: number;
  rationale?: string;
};

function stanceStyle(
  stance: string,
  yesLabel = "Yes",
  noLabel = "No"
) {
  if (stance === "lean_yes") {
    return {
      label: `Lean ${yesLabel}`,
      className: "border-up/40 bg-up/10 text-up",
    };
  }
  if (stance === "lean_no") {
    return {
      label: `Lean ${noLabel}`,
      className: "border-down/40 bg-down/10 text-down",
    };
  }
  return {
    label: "Stay away",
    className: "border-border bg-muted/50 text-muted-foreground",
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
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [impacts, setImpacts] = useState<LiveImpactResult[]>([]);
  const [background, setBackground] = useState<WikiBackground[]>([]);
  const [verdict, setVerdict] = useState<MarketVerdict | null>(null);
  const [plan, setPlan] = useState<EvidencePlanResult | null>(null);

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
      } = {};
      try {
        data = raw ? (JSON.parse(raw) as typeof data) : {};
      } catch {
        if (res.status === 504 || res.status === 408) {
          setMessage(
            "Analyze timed out on the host (504). Redeploy the faster path, or use a plan with ≥60s serverless duration."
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
      setImpacts(Array.isArray(data.impacts) ? data.impacts : []);
      setBackground(Array.isArray(data.background) ? data.background : []);
      setVerdict(data.verdict ?? null);
      setPlan(data.plan ?? null);
      setMessage(
        data.message ??
          `Scored ${data.scored ?? 0} · linked ${data.linked ?? 0}`
      );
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

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-col items-start gap-1.5">
        <button
          type="button"
          onClick={analyze}
          disabled={busy}
          className="bg-ink px-3 py-1.5 font-mono text-[11px] uppercase tracking-wide text-paper transition-opacity disabled:opacity-50"
        >
          {busy ? "Analyzing…" : "Analyze news impact"}
        </button>
        {message ? (
          <p className="font-mono text-[11px] text-muted-foreground">
            {message}
          </p>
        ) : null}
      </div>

      {queries.length > 0 ? (
        <section>
          <h3 className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            Searched
            {plan?.market_kind ? ` · ${plan.market_kind}` : ""}
            {plan?.evidence_mode ? ` · ${plan.evidence_mode}` : ""}
          </h3>
          <ul className="mt-2 flex flex-col gap-1">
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
            <p className="mt-2 text-xs text-muted-foreground">{plan.rationale}</p>
          ) : null}
        </section>
      ) : null}

      {verdict && stance ? (
        <div className={cn("border px-4 py-3", stance.className)}>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="font-mono text-[11px] uppercase tracking-wide">
              {stance.label}
            </p>
            <p className="font-mono text-[11px] opacity-80">
              {Math.round(verdict.confidence * 100)}% conf
            </p>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-foreground">
            {verdict.summary}
          </p>
          <p className="mt-2 font-mono text-[10px] uppercase tracking-wide text-muted-foreground">
            Informational only — not financial advice
          </p>
        </div>
      ) : null}

      {background.length > 0 ? (
        <section>
          <h3 className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            Background
          </h3>
          <ul className="mt-3 divide-y divide-border border-t border-border">
            {background.map((page) => (
              <li key={page.url} className="py-3">
                <a
                  href={page.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block transition-colors hover:bg-muted/30"
                >
                  <p className="text-sm font-medium tracking-tight">
                    {page.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {page.extract}
                  </p>
                  <p className="mt-1.5 font-mono text-[10px] uppercase tracking-wide text-signal">
                    Wikipedia →
                  </p>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {impacts.length > 0 ? (
        <section>
          <h3 className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
            Related news
          </h3>
          <ul className="mt-3 divide-y divide-border border-t border-border">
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
                  <p className="mt-2 text-sm font-medium tracking-tight">
                    {impact.news_headline}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {impact.reason}
                  </p>
                </>
              );
              return (
                <li key={impact.news_id} className="py-4">
                  {impact.news_url ? (
                    <a
                      href={impact.news_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block transition-colors hover:bg-muted/30"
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
