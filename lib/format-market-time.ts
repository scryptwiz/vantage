/** Locale-aware market window labels for the trading desk. */

export function formatMarketDateTime(iso: string | null | undefined): string | null {
  if (!iso?.trim()) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(t));
}

/** Compact for feed columns — date + short time. */
export function formatMarketDateShort(iso: string | null | undefined): string | null {
  if (!iso?.trim()) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(t));
}

export function marketWindowLabel(opts: {
  startAt?: string | null;
  endAt?: string | null;
  compact?: boolean;
}): string | null {
  const fmt = opts.compact ? formatMarketDateShort : formatMarketDateTime;
  const start = fmt(opts.startAt);
  const end = fmt(opts.endAt);
  if (start && end) return `Started ${start} · Ends ${end}`;
  if (start) return `Started ${start}`;
  if (end) return `Ends ${end}`;
  return null;
}
