import { Badge } from "@/components/ui/badge";
import type { EventBriefing } from "@/types/market";

export function MoveBriefing({ briefing }: { briefing: EventBriefing }) {
  const up = briefing.direction === "up";

  return (
    <section className="border-b border-border px-4 py-5 md:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold tracking-tight">Why it moved</h2>
        <Badge
          variant="secondary"
          className={
            up
              ? "font-mono text-[11px] text-up"
              : "font-mono text-[11px] text-down"
          }
        >
          {up ? "+" : "−"}
          {Math.abs(briefing.movedPoints).toFixed(1)} pts
        </Badge>
      </div>
      <h3 className="mt-2 text-base font-medium tracking-tight">
        {briefing.headline}
      </h3>
      <div className="mt-3 max-w-2xl space-y-3 text-sm leading-relaxed text-muted-foreground">
        {briefing.paragraphs.map((paragraph) => (
          <p key={paragraph.slice(0, 24)}>{paragraph}</p>
        ))}
      </div>
      <ul className="mt-4 space-y-1.5 border-t border-border pt-3">
        {briefing.citations.map((citation) => (
          <li key={citation.url} className="text-xs">
            <a
              href={citation.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-signal underline-offset-2 hover:underline"
            >
              {citation.source}
            </a>
            <span className="ml-2 font-mono text-muted-foreground">
              {new Date(citation.publishedAt).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
