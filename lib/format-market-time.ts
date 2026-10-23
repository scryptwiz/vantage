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

/**
 * Polymarket-style relative end copy for the markets list.
 * e.g. "Ends in 1 hr", "Ends in 5 days", "Ends in about 1 month"
 */
export function formatEndsIn(
  iso: string | null | undefined,
  nowMs: number = Date.now()
): string | null {
  if (!iso?.trim()) return null;
  const endMs = Date.parse(iso);
  if (!Number.isFinite(endMs)) return null;

  const diff = endMs - nowMs;
  if (diff <= 0) return "Ended";

  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  const week = 7 * day;
  const month = 30 * day;
  const year = 365 * day;

  if (diff < minute) return "Ends in <1 min";
  if (diff < hour) {
    const n = Math.round(diff / minute);
    return n === 1 ? "Ends in 1 min" : `Ends in ${n} min`;
  }
  if (diff < day) {
    const n = Math.round(diff / hour);
    return n === 1 ? "Ends in 1 hr" : `Ends in ${n} hrs`;
  }
  if (diff < week) {
    const n = Math.round(diff / day);
    return n === 1 ? "Ends in 1 day" : `Ends in ${n} days`;
  }
  if (diff < month) {
    const n = Math.round(diff / week);
    return n === 1 ? "Ends in 1 week" : `Ends in ${n} weeks`;
  }
  if (diff < year) {
    const n = Math.max(1, Math.round(diff / month));
    return n === 1 ? "Ends in about 1 month" : `Ends in about ${n} months`;
  }
  const n = Math.max(1, Math.round(diff / year));
  return n === 1 ? "Ends in about 1 year" : `Ends in about ${n} years`;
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
