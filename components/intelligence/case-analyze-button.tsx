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

export function CaseAnalyzeButton({ marketId }: { marketId: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [impacts, setImpacts] = useState<LiveImpactResult[]>([]);

  async function analyze() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/intelligence/${encodeURIComponent(marketId)}/analyze`,
        { method: "POST" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        linked?: number;
        scored?: number;
        error?: string;
        message?: string;
        impacts?: LiveImpactResult[];
      };
      if (!res.ok || !data.ok) {
        setMessage(data.error ?? "Analyze failed");
        return;
      }
      setImpacts(Array.isArray(data.impacts) ? data.impacts : []);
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

      {impacts.length > 0 ? (
        <ul className="divide-y divide-border border-t border-border">
          {impacts.map((impact) => {
            const lean =
              impact.direction === "yes"
                ? {
                    label: "YES lean",
                    className: "text-up border-up/40 bg-up/10",
                  }
                : impact.direction === "no"
                  ? {
                      label: "NO lean",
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
      ) : null}
    </div>
  );
}
