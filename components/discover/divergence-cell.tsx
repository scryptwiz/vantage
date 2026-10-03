import { cn } from "@/lib/utils";
import { formatPoints } from "@/lib/data";

const EDGE_THRESHOLD = 0.07;

export function DivergenceCell({ value }: { value: number }) {
  const isEdge = value >= EDGE_THRESHOLD;

  return (
    <span
      className={cn(
        "font-mono text-sm tabular-nums",
        isEdge ? "font-medium text-signal" : "text-muted-foreground"
      )}
    >
      {formatPoints(value)}
      {isEdge ? (
        <span className="ml-1.5 text-[10px] font-sans font-semibold uppercase tracking-wide">
          edge
        </span>
      ) : null}
    </span>
  );
}
