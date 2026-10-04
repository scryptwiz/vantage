import Link from "next/link";
import { formatPoints } from "@/lib/data";
import type { IntelCase } from "@/lib/data";

const verdictLabel: Record<string, string> = {
  false_signal: "Trap risk",
  research: "Research edge",
  related: "Related only",
  actionable: "Actionable",
  quiet: "Quiet",
};

const matchLabel: Record<string, string> = {
  equivalent: "Equivalent",
  related: "Related",
  uncertain: "Uncertain",
  different: "Different",
};

export function IntelFeed({ cases }: { cases: IntelCase[] }) {
  if (cases.length === 0) {
    return (
      <p className="px-4 py-10 text-sm text-muted-foreground md:px-6">
        No cases match this filter.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-border border-t border-border">
      {cases.map(({ event, intel, briefing }) => (
        <li key={event.id}>
          <Link
            href={`/events/${event.id}`}
            className="block px-4 py-5 transition-colors hover:bg-muted/40 md:px-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="font-mono text-[11px] uppercase tracking-wide text-signal">
                {verdictLabel[intel.verdict] ?? intel.verdict}
                <span className="text-muted-foreground">
                  {" "}
                  · match {matchLabel[intel.match] ?? intel.match}
                </span>
              </p>
              <p className="font-mono text-xs tabular-nums text-signal">
                {formatPoints(event.divergence)}
              </p>
            </div>
            <h2 className="mt-2 max-w-3xl text-base font-semibold tracking-tight text-foreground md:text-lg">
              {event.title}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm font-medium tracking-tight text-foreground">
              {intel.hook}
            </p>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {briefing?.headline ?? intel.matchNote}
            </p>
            <p className="mt-3 text-xs font-medium text-signal">
              Open case →
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
