import type { PricePoint } from "@/lib/adapters/polymarket-clob";

const W = 600;
const H = 140;
const PAD = 6;

export function ProbabilityChart({ points }: { points: PricePoint[] }) {
  if (points.length < 2) {
    return (
      <div className="flex h-36 items-center justify-center border border-border bg-card/40 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
        No price history yet
      </div>
    );
  }

  const t0 = points[0]!.t;
  const t1 = points[points.length - 1]!.t;
  const ps = points.map((pt) => pt.p);
  const lo = Math.max(0, Math.min(...ps) - 0.03);
  const hi = Math.min(1, Math.max(...ps) + 0.03);
  const x = (t: number) => PAD + ((t - t0) / Math.max(t1 - t0, 1)) * (W - PAD * 2);
  const y = (p: number) => PAD + (1 - (p - lo) / Math.max(hi - lo, 0.01)) * (H - PAD * 2);
  const line = points.map((pt, i) => `${i ? "L" : "M"}${x(pt.t).toFixed(1)},${y(pt.p).toFixed(1)}`).join(" ");
  const area = `${line} L${x(t1).toFixed(1)},${H - PAD} L${x(t0).toFixed(1)},${H - PAD} Z`;
  const first = points[0]!.p;
  const last = points[points.length - 1]!.p;
  const delta = (last - first) * 100;

  return (
    <div className="border border-border bg-card/40 px-3 py-3">
      <div className="flex items-baseline justify-between">
        <h3 className="font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
          Probability history · 7d
        </h3>
        <p className="font-mono text-xs tabular-nums">
          <span className="text-foreground">{(last * 100).toFixed(1)}%</span>{" "}
          <span className={delta >= 0 ? "text-up" : "text-down"}>
            {delta >= 0 ? "+" : ""}
            {delta.toFixed(1)} pts
          </span>
        </p>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-2 h-36 w-full text-signal"
        preserveAspectRatio="none"
        role="img"
        aria-label={`YES probability moved from ${(first * 100).toFixed(1)}% to ${(last * 100).toFixed(1)}% over 7 days`}
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1={PAD}
            x2={W - PAD}
            y1={PAD + f * (H - PAD * 2)}
            y2={PAD + f * (H - PAD * 2)}
            className="stroke-border"
            strokeWidth={1}
          />
        ))}
        <path d={area} fill="currentColor" opacity={0.08} />
        <path d={line} fill="none" stroke="currentColor" strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}
