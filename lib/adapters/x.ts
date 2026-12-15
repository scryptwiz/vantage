import { contentHash } from "@/lib/hash";
import type { UnifiedEvent } from "@/types/unified-event";

/**
 * Curated recent-search queries for prediction-market verticals.
 * Keep queries short — X recent search max query length is 512.
 * -is:retweet / lang:en reduce noise and credit spend.
 */
export const ALLOWED_X_SEARCHES = [
  {
    platform: "x_politics",
    query:
      "(election OR congress OR \"white house\" OR president) (breaking OR \"just in\" OR announces) -is:retweet -is:reply lang:en",
  },
  {
    platform: "x_sports",
    query:
      "(NBA OR NFL OR \"Premier League\" OR UFC) (injury OR trade OR scored OR wins) -is:retweet -is:reply lang:en",
  },
  {
    platform: "x_crypto",
    query:
      "(Bitcoin OR Ethereum OR crypto OR SEC) (ETF OR hack OR ban OR approval) -is:retweet -is:reply lang:en",
  },
  {
    platform: "x_space",
    query:
      "(SpaceX OR NASA OR Starship OR launch) (scrub OR success OR delay OR landing) -is:retweet -is:reply lang:en",
  },
  {
    platform: "x_markets",
    query:
      "(Polymarket OR Kalshi OR \"prediction market\") -is:retweet -is:reply lang:en",
  },
] as const;

const PER_QUERY_LIMIT = 10;
const QUERY_CONCURRENCY = 2;

/** Recent-search is expensive on paid X tiers — off unless explicitly enabled. */
export function xIngestEnabled(): boolean {
  const flag = process.env.X_INGEST_ENABLED?.trim().toLowerCase();
  if (flag === "0" || flag === "false" || flag === "off" || flag === "no") {
    return false;
  }
  if (flag === "1" || flag === "true" || flag === "on" || flag === "yes") {
    return true;
  }
  // Default off to avoid burning X credits on hourly cron.
  return false;
}

export type XFeedResult = {
  platform: string;
  ok: boolean;
  count: number;
  error?: string;
};

type XTweet = {
  id: string;
  text?: string;
  created_at?: string;
  author_id?: string;
};

type XUser = {
  id: string;
  username?: string;
  name?: string;
};

type XSearchResponse = {
  data?: XTweet[];
  includes?: { users?: XUser[] };
  errors?: Array<{ detail?: string; title?: string }>;
  title?: string;
  detail?: string;
};

function bearerToken(): string | null {
  // Use the env value as pasted from console.x.com — do not URL-decode;
  // decoding %2B/%3D in the token breaks Authorization.
  const raw = process.env.X_BEARER_TOKEN?.trim();
  return raw || null;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function normaliseTweet(
  tweet: XTweet,
  platform: string,
  usersById: Map<string, XUser>
): UnifiedEvent | null {
  const text = decodeEntities(tweet.text?.trim() ?? "");
  if (!tweet.id || !text) return null;

  const headline = text.length > 180 ? `${text.slice(0, 177)}…` : text;
  const user = tweet.author_id ? usersById.get(tweet.author_id) : undefined;
  const handle = user?.username ? `@${user.username}` : undefined;
  const url = handle
    ? `https://x.com/${user!.username}/status/${tweet.id}`
    : `https://x.com/i/web/status/${tweet.id}`;
  const published = tweet.created_at
    ? new Date(tweet.created_at).toISOString()
    : new Date().toISOString();
  const now = new Date().toISOString();
  const platformKey = `x:${tweet.id}`;

  return {
    id: crypto.randomUUID(),
    source_type: "news",
    source_platform: platform,
    headline,
    summary: text.slice(0, 300),
    body_text: text,
    published_at: published,
    ingested_at: now,
    sector: [],
    entities: [],
    geo_tags: [],
    keywords: [],
    news_meta: {
      url,
      author: handle,
    },
    content_hash: contentHash(platformKey, platform),
  };
}

async function fetchOneSearch(
  feed: (typeof ALLOWED_X_SEARCHES)[number],
  token: string
): Promise<{ events: UnifiedEvent[]; result: XFeedResult }> {
  const url = new URL("https://api.x.com/2/tweets/search/recent");
  url.searchParams.set("query", feed.query);
  url.searchParams.set("max_results", String(PER_QUERY_LIMIT));
  url.searchParams.set("tweet.fields", "created_at,author_id,lang");
  url.searchParams.set("expansions", "author_id");
  url.searchParams.set("user.fields", "username,name");

  try {
    const res = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(12_000),
      next: { revalidate: 0 },
    });

    const body = (await res.json().catch(() => ({}))) as XSearchResponse;

    if (!res.ok) {
      const detail =
        body.detail ||
        body.title ||
        body.errors?.[0]?.detail ||
        body.errors?.[0]?.title ||
        `HTTP ${res.status}`;
      return {
        events: [],
        result: {
          platform: feed.platform,
          ok: false,
          count: 0,
          error: detail,
        },
      };
    }

    const usersById = new Map<string, XUser>();
    for (const user of body.includes?.users ?? []) {
      usersById.set(user.id, user);
    }

    const events: UnifiedEvent[] = [];
    for (const tweet of body.data ?? []) {
      const event = normaliseTweet(tweet, feed.platform, usersById);
      if (event) events.push(event);
    }

    return {
      events,
      result: { platform: feed.platform, ok: true, count: events.length },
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

/**
 * Recent public posts via X API v2 (Bearer token).
 * Skips when X_INGEST_ENABLED is off (default) or X_BEARER_TOKEN is unset.
 */
export async function fetchAllowlistedX(): Promise<{
  events: UnifiedEvent[];
  feeds: XFeedResult[];
}> {
  if (!xIngestEnabled()) {
    return {
      events: [],
      feeds: [
        {
          platform: "x",
          ok: false,
          count: 0,
          error: "X_INGEST_ENABLED off (set true to spend X recent-search credits)",
        },
      ],
    };
  }

  const token = bearerToken();
  if (!token) {
    return {
      events: [],
      feeds: [
        {
          platform: "x",
          ok: false,
          count: 0,
          error: "X_BEARER_TOKEN unset",
        },
      ],
    };
  }

  const events: UnifiedEvent[] = [];
  const feeds: XFeedResult[] = [];
  const list = [...ALLOWED_X_SEARCHES];

  for (let i = 0; i < list.length; i += QUERY_CONCURRENCY) {
    const batch = list.slice(i, i + QUERY_CONCURRENCY);
    const settled = await Promise.all(
      batch.map((feed) => fetchOneSearch(feed, token))
    );
    for (const { events: batchEvents, result } of settled) {
      events.push(...batchEvents);
      feeds.push(result);
    }
  }

  return { events, feeds };
}
