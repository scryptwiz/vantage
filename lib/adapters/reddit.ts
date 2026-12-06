import { XMLParser } from "fast-xml-parser";
import { contentHash } from "@/lib/hash";
import type { UnifiedEvent } from "@/types/unified-event";

/** Public subreddit feeds — allowlist for prediction-market verticals. */
export const ALLOWED_REDDIT_SUBREDDITS = [
  { platform: "reddit_worldnews", subreddit: "worldnews" },
  { platform: "reddit_politics", subreddit: "politics" },
  { platform: "reddit_sports", subreddit: "sports" },
  { platform: "reddit_nba", subreddit: "nba" },
  { platform: "reddit_nfl", subreddit: "nfl" },
  { platform: "reddit_soccer", subreddit: "soccer" },
  { platform: "reddit_crypto", subreddit: "CryptoCurrency" },
  { platform: "reddit_space", subreddit: "space" },
  { platform: "reddit_spacex", subreddit: "spacex" },
  { platform: "reddit_polymarket", subreddit: "Polymarket" },
] as const;

const USER_AGENT =
  "web:VantagePredictionMarket:v1.0 (news ingest; contact=local-dev)";

const PER_SUBREDDIT_LIMIT = 15;
/** Gap between public (non-OAuth) requests to reduce 429s. */
const PUBLIC_GAP_MS = 1_200;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
});

export type RedditFeedResult = {
  platform: string;
  ok: boolean;
  count: number;
  error?: string;
};

type RedditJsonChild = {
  kind?: string;
  data?: {
    id?: string;
    title?: string;
    selftext?: string;
    permalink?: string;
    created_utc?: number;
    author?: string;
    stickied?: boolean;
    over_18?: boolean;
  };
};

type AtomEntry = {
  title?: string | { "#text"?: string };
  id?: string;
  link?:
    | string
    | { "@_href"?: string }
    | Array<{ "@_href"?: string; "@_rel"?: string }>;
  published?: string;
  updated?: string;
  content?: string | { "#text"?: string };
  author?: { name?: string };
  category?: { "@_term"?: string } | Array<{ "@_term"?: string }>;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function titleOf(value: AtomEntry["title"]): string {
  if (typeof value === "string") return value.trim();
  if (value?.["#text"]) return String(value["#text"]).trim();
  return "";
}

function linkOf(entry: AtomEntry): string {
  const link = entry.link;
  if (typeof link === "string") return link;
  if (Array.isArray(link)) {
    const alt = link.find((l) => l["@_rel"] === "alternate") ?? link[0];
    return alt?.["@_href"] ?? "";
  }
  return link?.["@_href"] ?? "";
}

function contentOf(entry: AtomEntry): string {
  const c = entry.content;
  if (typeof c === "string") return c;
  if (c?.["#text"]) return String(c["#text"]);
  return "";
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function isNsfwEntry(entry: AtomEntry): boolean {
  const cats = entry.category
    ? Array.isArray(entry.category)
      ? entry.category
      : [entry.category]
    : [];
  return cats.some((c) => (c["@_term"] ?? "").toLowerCase() === "nsfw");
}

function normaliseAtomEntry(
  entry: AtomEntry,
  platform: string
): UnifiedEvent | null {
  const headline = titleOf(entry.title);
  if (!headline || isNsfwEntry(entry)) return null;

  const url = linkOf(entry);
  const body = stripHtml(contentOf(entry) || headline).slice(0, 4000);
  const publishedRaw =
    entry.published ?? entry.updated ?? new Date().toISOString();
  let publishedIso: string;
  try {
    publishedIso = new Date(publishedRaw).toISOString();
  } catch {
    publishedIso = new Date().toISOString();
  }
  const now = new Date().toISOString();
  const dedupeKey = entry.id?.trim() || url || headline;

  return {
    id: crypto.randomUUID(),
    source_type: "news",
    source_platform: platform,
    headline,
    summary: body.slice(0, 300),
    body_text: body,
    published_at: publishedIso,
    ingested_at: now,
    sector: [],
    entities: [],
    geo_tags: [],
    keywords: [],
    news_meta: {
      url: url || `urn:reddit:${platform}:${contentHash(dedupeKey, platform)}`,
      author: entry.author?.name ? `u/${entry.author.name}` : undefined,
    },
    content_hash: contentHash(dedupeKey, platform),
  };
}

function normaliseJsonPost(
  child: RedditJsonChild,
  platform: string
): UnifiedEvent | null {
  const post = child.data;
  if (!post?.id || !post.title?.trim()) return null;
  if (post.stickied || post.over_18) return null;

  const headline = post.title.trim();
  const body = (post.selftext?.trim() || headline).slice(0, 4000);
  const permalink = post.permalink?.startsWith("http")
    ? post.permalink
    : `https://www.reddit.com${post.permalink ?? `/comments/${post.id}`}`;
  const published =
    typeof post.created_utc === "number"
      ? new Date(post.created_utc * 1000).toISOString()
      : new Date().toISOString();
  const now = new Date().toISOString();
  const dedupeKey = `t3_${post.id}`;

  return {
    id: crypto.randomUUID(),
    source_type: "news",
    source_platform: platform,
    headline,
    summary: body.slice(0, 300),
    body_text: body,
    published_at: published,
    ingested_at: now,
    sector: [],
    entities: [],
    geo_tags: [],
    keywords: [],
    news_meta: {
      url: permalink,
      author: post.author ? `u/${post.author}` : undefined,
    },
    content_hash: contentHash(dedupeKey, platform),
  };
}

function atomEntries(doc: unknown): AtomEntry[] {
  if (!doc || typeof doc !== "object") return [];
  const feed = (doc as { feed?: { entry?: AtomEntry | AtomEntry[] } }).feed;
  if (!feed?.entry) return [];
  return Array.isArray(feed.entry) ? feed.entry : [feed.entry];
}

async function redditOAuthToken(): Promise<string | null> {
  const clientId = process.env.REDDIT_CLIENT_ID?.trim();
  const clientSecret = process.env.REDDIT_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetch("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": USER_AGENT,
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(10_000),
    next: { revalidate: 0 },
  });
  if (!res.ok) return null;
  const body = (await res.json()) as { access_token?: string };
  return body.access_token?.trim() || null;
}

async function fetchOauthListing(
  feed: (typeof ALLOWED_REDDIT_SUBREDDITS)[number],
  token: string
): Promise<{ events: UnifiedEvent[]; error?: string }> {
  const url = new URL(
    `https://oauth.reddit.com/r/${feed.subreddit}/hot`
  );
  url.searchParams.set("limit", String(PER_SUBREDDIT_LIMIT));
  url.searchParams.set("raw_json", "1");

  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    },
    signal: AbortSignal.timeout(10_000),
    next: { revalidate: 0 },
  });
  if (!res.ok) {
    return { events: [], error: `OAuth HTTP ${res.status}` };
  }
  const doc = (await res.json()) as {
    data?: { children?: RedditJsonChild[] };
  };
  const events: UnifiedEvent[] = [];
  for (const child of doc.data?.children ?? []) {
    const event = normaliseJsonPost(child, feed.platform);
    if (event) events.push(event);
  }
  return { events };
}

async function fetchRss(
  feed: (typeof ALLOWED_REDDIT_SUBREDDITS)[number]
): Promise<{ events: UnifiedEvent[]; error?: string }> {
  const url = `https://www.reddit.com/r/${feed.subreddit}/.rss`;
  const res = await fetch(url, {
    headers: {
      Accept:
        "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
      "User-Agent": USER_AGENT,
    },
    signal: AbortSignal.timeout(10_000),
    next: { revalidate: 0 },
  });
  if (!res.ok) {
    return { events: [], error: `RSS HTTP ${res.status}` };
  }
  const xml = await res.text();
  const doc = parser.parse(xml);
  const events: UnifiedEvent[] = [];
  for (const entry of atomEntries(doc).slice(0, PER_SUBREDDIT_LIMIT)) {
    const event = normaliseAtomEntry(entry, feed.platform);
    if (event) events.push(event);
  }
  return { events };
}

async function fetchPublicJson(
  feed: (typeof ALLOWED_REDDIT_SUBREDDITS)[number]
): Promise<{ events: UnifiedEvent[]; error?: string }> {
  const url = new URL(
    `https://www.reddit.com/r/${feed.subreddit}/hot.json`
  );
  url.searchParams.set("limit", String(PER_SUBREDDIT_LIMIT));
  url.searchParams.set("raw_json", "1");

  const res = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT,
    },
    signal: AbortSignal.timeout(10_000),
    next: { revalidate: 0 },
  });
  if (!res.ok) {
    return { events: [], error: `JSON HTTP ${res.status}` };
  }
  const doc = (await res.json()) as {
    data?: { children?: RedditJsonChild[] };
  };
  const events: UnifiedEvent[] = [];
  for (const child of doc.data?.children ?? []) {
    const event = normaliseJsonPost(child, feed.platform);
    if (event) events.push(event);
  }
  return { events };
}

async function fetchOneSubreddit(
  feed: (typeof ALLOWED_REDDIT_SUBREDDITS)[number],
  oauthToken: string | null
): Promise<{ events: UnifiedEvent[]; result: RedditFeedResult }> {
  try {
    if (oauthToken) {
      const oauth = await fetchOauthListing(feed, oauthToken);
      if (oauth.events.length > 0) {
        return {
          events: oauth.events,
          result: {
            platform: feed.platform,
            ok: true,
            count: oauth.events.length,
          },
        };
      }
      if (oauth.error) {
        return {
          events: [],
          result: {
            platform: feed.platform,
            ok: false,
            count: 0,
            error: oauth.error,
          },
        };
      }
    }

    const rss = await fetchRss(feed);
    if (rss.events.length > 0) {
      return {
        events: rss.events,
        result: { platform: feed.platform, ok: true, count: rss.events.length },
      };
    }

    const json = await fetchPublicJson(feed);
    if (json.events.length > 0) {
      return {
        events: json.events,
        result: {
          platform: feed.platform,
          ok: true,
          count: json.events.length,
        },
      };
    }

    return {
      events: [],
      result: {
        platform: feed.platform,
        ok: false,
        count: 0,
        error: json.error || rss.error || "empty feed",
      },
    };
  } catch (error) {
    return {
      events: [],
      result: {
        platform: feed.platform,
        ok: false,
        count: 0,
        error: error instanceof Error ? error.message : "fetch failed",
      },
    };
  }
}

export async function fetchAllowlistedReddit(): Promise<{
  events: UnifiedEvent[];
  feeds: RedditFeedResult[];
}> {
  const events: UnifiedEvent[] = [];
  const feeds: RedditFeedResult[] = [];
  const list = [...ALLOWED_REDDIT_SUBREDDITS];
  const oauthToken = await redditOAuthToken().catch(() => null);

  for (let i = 0; i < list.length; i++) {
    if (!oauthToken && i > 0) await sleep(PUBLIC_GAP_MS);
    const { events: batchEvents, result } = await fetchOneSubreddit(
      list[i],
      oauthToken
    );
    events.push(...batchEvents);
    feeds.push(result);
  }

  return { events, feeds };
}
