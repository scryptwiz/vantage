/** On-demand Wikipedia background for a market (not cron-ingested). */

import {
  isMatchMetaLabel,
  parseMatchupSides,
} from "@/lib/outcome-labels";

export type WikipediaPage = {
  title: string;
  url: string;
  extract: string;
  thumbnail: string | null;
};

const USER_AGENT =
  "VantagePredictionMarket/1.0 (https://github.com; intel-background; contact=local-dev)";
const EXTRACT_MAX = 1200;
const MAX_PAGES = 2;

const MONTHS =
  "January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";

/** Short Polymarket nicknames → full Wikipedia team titles (NFL). */
const NFL_FULL_NAME: Record<string, string> = {
  bills: "Buffalo Bills",
  dolphins: "Miami Dolphins",
  patriots: "New England Patriots",
  jets: "New York Jets",
  ravens: "Baltimore Ravens",
  bengals: "Cincinnati Bengals",
  browns: "Cleveland Browns",
  steelers: "Pittsburgh Steelers",
  texans: "Houston Texans",
  colts: "Indianapolis Colts",
  jaguars: "Jacksonville Jaguars",
  titans: "Tennessee Titans",
  broncos: "Denver Broncos",
  chiefs: "Kansas City Chiefs",
  raiders: "Las Vegas Raiders",
  chargers: "Los Angeles Chargers",
  cowboys: "Dallas Cowboys",
  giants: "New York Giants",
  eagles: "Philadelphia Eagles",
  commanders: "Washington Commanders",
  bears: "Chicago Bears",
  lions: "Detroit Lions",
  packers: "Green Bay Packers",
  vikings: "Minnesota Vikings",
  falcons: "Atlanta Falcons",
  panthers: "Carolina Panthers",
  saints: "New Orleans Saints",
  buccaneers: "Tampa Bay Buccaneers",
  "buccs": "Tampa Bay Buccaneers",
  cardinals: "Arizona Cardinals",
  rams: "Los Angeles Rams",
  "49ers": "San Francisco 49ers",
  niners: "San Francisco 49ers",
  seahawks: "Seattle Seahawks",
};

const NBA_FULL_NAME: Record<string, string> = {
  lakers: "Los Angeles Lakers",
  celtics: "Boston Celtics",
  warriors: "Golden State Warriors",
  knicks: "New York Knicks",
  nets: "Brooklyn Nets",
  heat: "Miami Heat",
  bucks: "Milwaukee Bucks",
  sixers: "Philadelphia 76ers",
  "76ers": "Philadelphia 76ers",
  nuggets: "Denver Nuggets",
  suns: "Phoenix Suns",
  mavs: "Dallas Mavericks",
  mavericks: "Dallas Mavericks",
  thunder: "Oklahoma City Thunder",
  wolves: "Minnesota Timberwolves",
  timberwolves: "Minnesota Timberwolves",
};

function wikiHeaders(): HeadersInit {
  return {
    Accept: "application/json",
    "User-Agent": USER_AGENT,
  };
}

async function wikiGet(url: string): Promise<Response | null> {
  try {
    return await fetch(url, {
      headers: wikiHeaders(),
      signal: AbortSignal.timeout(5_000),
      next: { revalidate: 0 },
    });
  } catch {
    return null;
  }
}

/** Outcome labels that are dates, Yes/No, placeholders — not wiki entities. */
export function isThinGroupLabel(label: string | null | undefined): boolean {
  const raw = label?.trim() ?? "";
  if (raw.length < 2) return true;
  if (isMatchMetaLabel(raw)) return true;
  if (/^(yes|no|other|over|under)$/i.test(raw)) return true;
  if (/^person\s+[a-z]$/i.test(raw)) return true;
  if (/^\d+(\.\d+)?%?$/.test(raw)) return true;
  if (/^\d{4}$/.test(raw)) return true;
  if (new RegExp(`^(${MONTHS})\\s+\\d{1,2}(,\\s*\\d{4})?$`, "i").test(raw)) {
    return true;
  }
  if (new RegExp(`^\\d{1,2}\\s+(${MONTHS})(,\\s*\\d{4})?$`, "i").test(raw)) {
    return true;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return true;
  if (/^q[1-4]\s*\d{4}$/i.test(raw)) return true;
  return false;
}

/** Strip Polymarket UI noise so MediaWiki search can match real topics. */
export function normalizeWikiQuery(text: string): string {
  return text
    .replace(/\.{2,}/g, " ")
    .replace(/[?！!]+/g, " ")
    .replace(/^will\s+/i, "")
    .replace(/\s+through\s+((?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\s+\d{1,2}(?:,\s*\d{4})?|\d{4}-\d{2}-\d{2})\s*$/i, " ")
    .replace(/\s+by\s+((?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2}(?:,\s*\d{4})?)\s*$/i, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

export function sportHint(text: string): string | null {
  if (/\bLoL\b|League of Legends/i.test(text)) return "League of Legends";
  if (/\bCS:?GO\b|\bCS2\b|Counter-Strike/i.test(text)) return "Counter-Strike";
  if (/\bDota\b/i.test(text)) return "Dota 2";
  if (/\bValorant\b/i.test(text)) return "Valorant";
  if (/\bNBA\b|basketball/i.test(text)) return "NBA";
  if (/\bNFL\b|football game|American football/i.test(text)) return "NFL";
  if (/\bMLB\b|baseball/i.test(text)) return "MLB";
  if (/\bNHL\b|hockey/i.test(text)) return "NHL";
  if (/\besport/i.test(text)) return "esports";
  return null;
}

/** Expand "Bills" → "Buffalo Bills" when sport context is known. */
export function expandTeamName(side: string, sport: string | null): string {
  const key = side.trim().toLowerCase().replace(/\./g, "");
  if (sport === "NFL" && NFL_FULL_NAME[key]) return NFL_FULL_NAME[key]!;
  if (sport === "NBA" && NBA_FULL_NAME[key]) return NBA_FULL_NAME[key]!;
  return side.trim();
}

/**
 * Prefer event / teams over thin labels like "Game 3 Winner" or "October 31".
 */
export function wikipediaSearchQueries(input: {
  headline: string;
  eventTitle?: string | null;
  groupItemTitle?: string | null;
  description?: string | null;
}): string[] {
  const event = input.eventTitle?.trim() || "";
  const group = input.groupItemTitle?.trim() || "";
  const headline = input.headline.trim();
  const description = input.description?.trim() || "";
  const thinGroup = isThinGroupLabel(group);
  const blob = `${event} ${headline} ${group} ${description}`;
  const sport = sportHint(blob);
  const matchup =
    parseMatchupSides(event) ||
    parseMatchupSides(headline) ||
    parseMatchupSides(group);

  const queries: string[] = [];
  const push = (raw: string) => {
    const t = normalizeWikiQuery(raw);
    if (t.length >= 3 && !queries.includes(t)) queries.push(t);
  };

  // Matchup markets: full team names + sport — never bare nicknames alone
  if (matchup) {
    const [a0, b0] = matchup;
    const a = expandTeamName(a0, sport);
    const b = expandTeamName(b0, sport);
    if (sport) {
      push(`${a} ${sport}`);
      push(`${b} ${sport}`);
    }
    push(a);
    push(b);
    return queries.slice(0, 4);
  }

  if (event) push(event);

  if (group && !thinGroup) {
    const entity = expandTeamName(group, sport);
    if (event) push(`${entity} ${event}`);
    if (sport) push(`${entity} ${sport}`);
    push(entity);
  }

  if (headline && !isThinGroupLabel(headline)) push(headline);

  return queries.slice(0, 4);
}

/** First query helper for tests / callers. */
export function wikipediaSearchQuery(input: {
  headline: string;
  eventTitle?: string | null;
  groupItemTitle?: string | null;
  description?: string | null;
}): string {
  return wikipediaSearchQueries(input)[0] ?? "";
}

function isCalendarNoisePage(page: WikipediaPage): boolean {
  const title = page.title.trim();
  if (new RegExp(`^(${MONTHS})\\s+\\d{1,2}$`, "i").test(title)) return true;
  if (/liturgics|liturgical calendar/i.test(title)) return true;
  if (/day of the year in the Gregorian calendar/i.test(page.extract)) {
    return true;
  }
  return false;
}

const SONG_NOISE =
  /\bsong\b|\bsingle\b|\balbum\b|discography|girl group|boy band|soundtrack|music video|destiny'?s child|beyoncé|recorded by/i;

const SPORT_EXTRACT =
  /National Football League|\bNFL\b|American football|football team|basketball|NBA|Major League Baseball|\bMLB\b|National Hockey League|\bNHL\b|esports|League of Legends|Counter-Strike|professional (American )?football|soccer club|Premier League/i;

const META_SPORT_PAGE =
  /^List of | season$| starting | roster| draft|–\d{2} |\d{4} .+ season/i;

/** Drop pages that clearly miss the market topic. */
function isIrrelevantPage(
  page: WikipediaPage,
  anchors: string[],
  sport: string | null,
  isMatchup: boolean
): boolean {
  const hay = `${page.title} ${page.extract}`.toLowerCase();
  const title = page.title.toLowerCase();

  // Destiny's Child "Bills, Bills, Bills" etc.
  if (SONG_NOISE.test(hay)) return true;
  if (
    /thoroughbred|racehorse|kentucky derby|breeders' cup|the game awards/i.test(
      hay
    )
  ) {
    return true;
  }
  // Prefer franchise pages over "List of…" / season stubs
  if (isMatchup && META_SPORT_PAGE.test(page.title)) return true;

  if (isMatchup || sport) {
    // Sports contracts must land on sports pages
    if (!SPORT_EXTRACT.test(`${page.title} ${page.extract}`)) return true;
  }

  if (anchors.length === 0) return false;

  const hits = anchors.filter((a) => {
    const t = a.toLowerCase();
    return t.length >= 3 && (hay.includes(t) || title.includes(t));
  });

  const strong = anchors.filter((a) => a.length >= 5);
  if (strong.length > 0 && hits.length === 0) return true;
  return false;
}

async function searchTitles(query: string, limit = MAX_PAGES): Promise<string[]> {
  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("list", "search");
  url.searchParams.set("srsearch", query);
  url.searchParams.set("srlimit", String(Math.max(limit + 2, 5)));
  url.searchParams.set("srnamespace", "0");
  url.searchParams.set("format", "json");

  const res = await wikiGet(url.toString());
  if (!res?.ok) return [];

  const data = (await res.json()) as {
    query?: { search?: Array<{ title?: string }> };
  };
  const rows = data.query?.search ?? [];
  return rows
    .map((row) => row.title?.trim() ?? "")
    .filter(Boolean)
    .slice(0, limit + 2);
}

async function fetchPageSummary(title: string): Promise<WikipediaPage | null> {
  const encoded = encodeURIComponent(title.replace(/ /g, "_"));
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encoded}`;
  const res = await wikiGet(url);
  if (!res || res.status === 404) return null;
  if (!res.ok) return null;

  const data = (await res.json()) as {
    title?: string;
    extract?: string;
    content_urls?: { desktop?: { page?: string } };
    thumbnail?: { source?: string };
    type?: string;
  };

  if (data.type === "disambiguation") return null;

  const extract = (data.extract ?? "").trim().slice(0, EXTRACT_MAX);
  if (!extract) return null;

  const pageTitle = (data.title ?? title).trim();
  const pageUrl =
    data.content_urls?.desktop?.page?.trim() ||
    `https://en.wikipedia.org/wiki/${encodeURIComponent(pageTitle.replace(/ /g, "_"))}`;

  return {
    title: pageTitle,
    url: pageUrl,
    extract,
    thumbnail: data.thumbnail?.source?.trim() || null,
  };
}

/**
 * Fetch 1–2 Wikipedia summaries relevant to a market.
 * Fails soft: returns [] on any network/API error.
 */
export async function fetchWikipediaContext(input: {
  headline: string;
  eventTitle?: string | null;
  groupItemTitle?: string | null;
  description?: string | null;
}): Promise<WikipediaPage[]> {
  const queries = wikipediaSearchQueries(input);
  if (queries.length === 0) return [];

  const blob = `${input.eventTitle ?? ""} ${input.headline} ${input.groupItemTitle ?? ""} ${input.description ?? ""}`;
  const sport = sportHint(blob);
  const matchup =
    parseMatchupSides(input.eventTitle) ||
    parseMatchupSides(input.headline) ||
    parseMatchupSides(input.groupItemTitle);

  const expandedSides = matchup
    ? ([
        expandTeamName(matchup[0], sport),
        expandTeamName(matchup[1], sport),
      ] as const)
    : null;

  const anchors = [
    ...(expandedSides ?? []),
    ...(matchup ?? []),
    sport,
    input.groupItemTitle && !isThinGroupLabel(input.groupItemTitle)
      ? expandTeamName(input.groupItemTitle, sport)
      : null,
  ].filter((x): x is string => Boolean(x && x.trim()));

  try {
    const seenTitles = new Set<string>();
    const pages: WikipediaPage[] = [];

    const accept = (page: WikipediaPage | null): boolean => {
      if (!page || isCalendarNoisePage(page)) return false;
      if (isIrrelevantPage(page, anchors, sport, Boolean(matchup))) return false;
      const key = page.title.toLowerCase();
      if (seenTitles.has(key)) return false;
      seenTitles.add(key);
      pages.push(page);
      return true;
    };

    // Matchups: hit franchise pages directly (Buffalo Bills, not a song / list page)
    if (expandedSides) {
      for (const name of expandedSides) {
        if (pages.length >= MAX_PAGES) break;
        accept(await fetchPageSummary(name));
      }
    }

    for (const query of queries) {
      if (pages.length >= MAX_PAGES) break;
      const titles = await searchTitles(query, MAX_PAGES);
      for (const title of titles) {
        if (pages.length >= MAX_PAGES) break;
        const key = title.toLowerCase();
        if (seenTitles.has(key)) continue;
        accept(await fetchPageSummary(title));
      }
    }

    return pages;
  } catch {
    return [];
  }
}

function hitsAvoidList(page: WikipediaPage, avoid: string[]): boolean {
  if (avoid.length === 0) return false;
  const hay = `${page.title} ${page.extract}`.toLowerCase();
  return avoid.some((a) => {
    const t = a.trim().toLowerCase();
    return t.length >= 3 && hay.includes(t);
  });
}

/**
 * Prefer planner-chosen Wikipedia titles (exact page), then search fallback.
 */
export async function fetchWikipediaByEntities(
  entities: string[],
  opts?: { avoid?: string[]; limit?: number }
): Promise<WikipediaPage[]> {
  const limit = Math.min(Math.max(opts?.limit ?? MAX_PAGES, 1), 3);
  const avoid = opts?.avoid ?? [];
  const pages: WikipediaPage[] = [];
  const seen = new Set<string>();

  const take = (page: WikipediaPage | null) => {
    if (!page) return;
    if (SONG_NOISE.test(`${page.title} ${page.extract}`)) return;
    if (META_SPORT_PAGE.test(page.title)) return;
    if (hitsAvoidList(page, avoid)) return;
    const key = page.title.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    pages.push(page);
  };

  try {
    for (const entity of entities) {
      if (pages.length >= limit) break;
      const name = entity.trim();
      if (name.length < 2) continue;
      take(await fetchPageSummary(name));
      if (pages.length >= limit) break;
      if (seen.has(name.toLowerCase())) continue;
      const titles = await searchTitles(name, 3);
      for (const title of titles) {
        if (pages.length >= limit) break;
        take(await fetchPageSummary(title));
      }
    }
  } catch {
    return pages;
  }

  return pages;
}
