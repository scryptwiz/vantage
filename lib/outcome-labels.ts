/**
 * Map Polymarket Yes/No tokens to human outcome names for matchup markets.
 * Parent events like "KT Rolster – Team Vitality" are not Yes/No in the UI sense.
 */

export type OutcomeLabels = {
  yesLabel: string;
  noLabel: string;
  /** True when we mapped to named sides (teams/people), not generic Yes/No. */
  named: boolean;
};

const VS_SPLIT =
  /\s+(?:vs\.?|versus|–|—|-)\s+/i;

const MONTHS =
  "January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";

/** Thin outcome titles that should not drive wiki or side labels alone. */
export function isMatchMetaLabel(label: string | null | undefined): boolean {
  const raw = label?.trim() ?? "";
  if (!raw) return true;
  if (/^game\s*\d+(\s+winner)?$/i.test(raw)) return true;
  if (/^(match|series|set|map)\s*(winner|\d+)?$/i.test(raw)) return true;
  if (/^winner$/i.test(raw)) return true;
  return false;
}

/** Dates / Yes-No placeholders — not Buy labels (e.g. ceasefire "October 15"). */
export function isThinOutcomeLabel(label: string | null | undefined): boolean {
  const raw = label?.trim() ?? "";
  if (!raw) return true;
  if (isMatchMetaLabel(raw)) return true;
  if (/^(yes|no|other|over|under)$/i.test(raw)) return true;
  if (new RegExp(`^(${MONTHS})\\s+\\d{1,2}(,\\s*\\d{4})?$`, "i").test(raw)) {
    return true;
  }
  if (new RegExp(`^\\d{1,2}\\s+(${MONTHS})(,\\s*\\d{4})?$`, "i").test(raw)) {
    return true;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return true;
  return false;
}

/** Parse "A vs B" / "A – B" style matchups from an event title. */
export function parseMatchupSides(
  text: string | null | undefined
): [string, string] | null {
  const raw = text?.trim() ?? "";
  if (!raw) return null;
  // Drop trailing tournament suffix after " - " when both sides are before it
  // e.g. "LoL: KT vs Vitality (BO5) - Demacia Cup..."
  const stripped = raw
    .replace(/^[A-Za-z]{2,6}:\s*/i, "") // LoL: / CS: / NBA:
    .replace(/\s*\((?:BO|Bo)\d+\)\s*/g, " ")
    .trim();

  const parts = stripped.split(VS_SPLIT);
  if (parts.length < 2) return null;

  let a = parts[0]!.trim();
  let b = parts[1]!.trim();
  // If second part still has " - Tournament", keep left of first " - "
  const dash = b.indexOf(" - ");
  if (dash > 0) b = b.slice(0, dash).trim();
  // Same for first if weird
  const dashA = a.lastIndexOf(" - ");
  if (dashA > 0 && a.length - dashA < 40) a = a.slice(0, dashA).trim();

  if (a.length < 2 || b.length < 2) return null;
  if (a.length > 60 || b.length > 60) return null;
  return [a, b];
}

/**
 * Decide Buy labels for the case page.
 * For "Will KT Rolster win Game 3?" under "KT – Vitality", Yes→KT, No→Vitality.
 */
export function resolveOutcomeLabels(input: {
  headline: string;
  eventTitle?: string | null;
  groupItemTitle?: string | null;
}): OutcomeLabels {
  const group = input.groupItemTitle?.trim() || "";
  const event = input.eventTitle?.trim() || "";
  const headline = input.headline.trim();

  const matchup =
    parseMatchupSides(event) ||
    parseMatchupSides(headline) ||
    parseMatchupSides(group);

  if (matchup) {
    const [a, b] = matchup;
    // If group is one side, Yes = that side, No = the other
    if (group && !isThinOutcomeLabel(group)) {
      const g = group.toLowerCase();
      if (a.toLowerCase().includes(g) || g.includes(a.toLowerCase())) {
        return { yesLabel: a, noLabel: b, named: true };
      }
      if (b.toLowerCase().includes(g) || g.includes(b.toLowerCase())) {
        return { yesLabel: b, noLabel: a, named: true };
      }
    }
    // "Will X win …" → Yes = X
    const winMatch = headline.match(
      /^will\s+(.+?)\s+win\b/i
    );
    if (winMatch?.[1]) {
      const who = winMatch[1].trim();
      const w = who.toLowerCase();
      if (a.toLowerCase().includes(w) || w.includes(a.toLowerCase())) {
        return { yesLabel: a, noLabel: b, named: true };
      }
      if (b.toLowerCase().includes(w) || w.includes(b.toLowerCase())) {
        return { yesLabel: b, noLabel: a, named: true };
      }
      return { yesLabel: who, noLabel: "Other", named: true };
    }
    // Default: show both sides (Yes = first listed / favorite framing)
    return { yesLabel: a, noLabel: b, named: true };
  }

  // Named entity outcomes (person, team) — not dates / Game N / Yes-No placeholders
  if (group && !isThinOutcomeLabel(group) && group.length <= 48) {
    return { yesLabel: group, noLabel: "No", named: true };
  }

  // Default binary — resolution rules define what Yes/No mean
  return { yesLabel: "Yes", noLabel: "No", named: false };
}
