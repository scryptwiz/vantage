/** Locale-aware market window labels for the trading desk. */

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parse venue end times. Date-only values (YYYY-MM-DD) mean end-of-day UTC,
 * not midnight — otherwise open markets look "Ended" the whole calendar day.
 */
export function parseMarketEndMs(iso: string | null | undefined): number | null {
  if (!iso?.trim()) return null;
  const raw = iso.trim();
  const dateOnly = raw.match(DATE_ONLY);
  if (dateOnly) {
    const y = Number(dateOnly[1]);
    const m = Number(dateOnly[2]);
    const d = Number(dateOnly[3]);
    const end = Date.UTC(y, m - 1, d, 23, 59, 59, 999);
    return Number.isFinite(end) ? end : null;
  }
  const t = Date.parse(raw);
  return Number.isFinite(t) ? t : null;
}

/** Normalize for storage — date-only → end of that UTC day. */
export function normalizeMarketEndIso(
  iso: string | null | undefined
): string | undefined {
  const ms = parseMarketEndMs(iso);
  if (ms == null) return undefined;
  return new Date(ms).toISOString();
}

export function formatMarketDateTime(iso: string | null | undefined): string | null {
  const t = parseMarketEndMs(iso) ?? (iso?.trim() ? Date.parse(iso) : NaN);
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
  const t = parseMarketEndMs(iso) ?? (iso?.trim() ? Date.parse(iso) : NaN);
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
 *
 * The intelligence board only lists open/active markets. A past endDate is a
 * soft schedule (trading continues until resolution) — never label those
 * "Ended". Missing end → "Open" when listed as still open, otherwise null.
 */
export function formatEndsIn(
  iso: string | null | undefined,
  nowMs: number = Date.now(),
  opts?: { stillOpen?: boolean }
): string | null {
  const endMs = parseMarketEndMs(iso);
  if (endMs == null) {
    return opts?.stillOpen ? "Open" : null;
  }

  const diff = endMs - nowMs;
  if (diff <= 0) {
    // Soft schedule past; still tradable until venue settles.
    if (opts?.stillOpen !== false) return "Open";
    return "Ended";
  }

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
