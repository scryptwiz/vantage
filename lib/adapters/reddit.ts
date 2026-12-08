import { contentHash } from "@/lib/hash";
import { hasMonidKey, monidRun } from "@/lib/monid/client";
import type { UnifiedEvent } from "@/types/unified-event";

/**
 * Reddit ingest via Monid (preferred) — no Reddit OAuth / public rate limits.
 * @see https://app.monid.ai/tools/reddit
 * @see https://monid.ai/tools/reddit.md
 */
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

const PER_SUBREDDIT_LIMIT = 15;

export type RedditFeedResult = {
  platform: string;
  ok: boolean;
  count: number;
  error?: string;
  via?: "monid" | "none";
};

type LoosePost = {
  id?: string;
  postId?: string;
  name?: string;
  title?: string;
  selftext?: string;
  body?: string;
  text?: string;
  content?: string;
  permalink?: string;
  url?: string;
  link?: string;
  created_utc?: number;
  createdUtc?: number;
  createdAt?: string | number;
  created?: string | number;
  author?: string | { name?: string };
  stickied?: boolean;
  over_18?: boolean;
  over18?: boolean;
  nsfw?: boolean;
};

function asArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (value == null) return [];
  return [value];
}

function pickPosts(output: unknown): LoosePost[] {
  if (!output) return [];
  if (Array.isArray(output)) {
    return output.flatMap((row) => {
      if (!row || typeof row !== "object") return [];
      const o = row as Record<string, unknown>;
      if (typeof o.title === "string") return [row as LoosePost];
      if (Array.isArray(o.posts)) return o.posts as LoosePost[];
      if (Array.isArray(o.data)) return o.data as LoosePost[];
      if (Array.isArray(o.children)) {
        return (o.children as Array<{ data?: LoosePost } | LoosePost>).map(
          (c) => (("data" in c && c.data ? c.data : c) as LoosePost)
        );
      }
      return [];
    });
  }
  if (typeof output !== "object") return [];
  const root = output as Record<string, unknown>;
  for (const key of ["posts", "items", "results", "data", "children"]) {
    const v = root[key];
    if (Array.isArray(v) && v.length) {
      if (key === "children") {
        return v.map((c) => {
          if (c && typeof c === "object" && "data" in c) {
            return (c as { data: LoosePost }).data;
          }
          return c as LoosePost;
        });
      }
      if (key === "data") {
        const first = v[0];
        if (first && typeof first === "object" && "title" in (first as object)) {
          return v as LoosePost[];
        }
        const nested = (first as { children?: unknown })?.children;
        if (Array.isArray(nested)) {
          return nested.map((c) =>
            c && typeof c === "object" && "data" in c
              ? (c as { data: LoosePost }).data
              : (c as LoosePost)
          );
        }
      }
      return v as LoosePost[];
    }
  }
  // TikHub-style feed cells mixed with ads — keep anything with a title + id-like field.
  const cells = asArray(root.feed ?? root.elements ?? root.list);
  return cells.filter(
    (c): c is LoosePost =>
      Boolean(c && typeof c === "object" && typeof (c as LoosePost).title === "string")
  );
}

function authorName(author: LoosePost["author"]): string | undefined {
  if (!author) return undefined;
  if (typeof author === "string") return author.replace(/^u\//, "");
  return author.name?.replace(/^u\//, "");
}

function postId(post: LoosePost): string | null {
  const raw = post.id ?? post.postId ?? post.name;
  if (!raw) return null;
  const id = String(raw);
  return id.startsWith("t3_") ? id.slice(3) : id;
}

function publishedIso(post: LoosePost): string {
  if (typeof post.created_utc === "number") {
    return new Date(post.created_utc * 1000).toISOString();
  }
  if (typeof post.createdUtc === "number") {
    return new Date(post.createdUtc * 1000).toISOString();
  }
  for (const v of [post.createdAt, post.created]) {
    if (typeof v === "number") {
      return new Date(v > 1e12 ? v : v * 1000).toISOString();
    }
    if (typeof v === "string" && v.trim()) {
      const ms = Date.parse(v);
      if (Number.isFinite(ms)) return new Date(ms).toISOString();
    }
  }
  return new Date().toISOString();
}

function permalinkOf(post: LoosePost, id: string, subreddit: string): string {
  const raw = post.permalink ?? post.url ?? post.link;
  if (raw?.startsWith("http")) return raw;
  if (raw?.startsWith("/")) return `https://www.reddit.com${raw}`;
  return `https://www.reddit.com/r/${subreddit}/comments/${id}`;
}

function normaliseMonidPost(
  post: LoosePost,
  platform: string,
  subreddit: string
): UnifiedEvent | null {
  const id = postId(post);
  const headline = post.title?.trim();
  if (!id || !headline) return null;
  if (post.stickied || post.over_18 || post.over18 || post.nsfw) return null;

  const body = (
    post.selftext?.trim() ||
    post.body?.trim() ||
    post.text?.trim() ||
    post.content?.trim() ||
    headline
  ).slice(0, 4000);
  const now = new Date().toISOString();
  const dedupeKey = `t3_${id}`;
  const author = authorName(post.author);

  return {
    id: crypto.randomUUID(),
    source_type: "news",
    source_platform: platform,
    headline,
    summary: body.slice(0, 300),
    body_text: body,
    published_at: publishedIso(post),
    ingested_at: now,
    sector: [],
    entities: [],
    geo_tags: [],
    keywords: [],
    news_meta: {
      url: permalinkOf(post, id, subreddit),
      author: author ? `u/${author}` : undefined,
    },
    content_hash: contentHash(dedupeKey, platform),
  };
}

async function fetchViaLitescrape(
  subreddit: string
): Promise<{ posts: LoosePost[]; error?: string }> {
  const result = await monidRun("litescrape", "/reddit/subreddit-posts", {
    subreddit,
    sort: "hot",
    limit: PER_SUBREDDIT_LIMIT,
  });
  if (result.error) return { posts: [], error: result.error };
  if (result.status && result.status !== "COMPLETED") {
    return { posts: [], error: `Monid status ${result.status}` };
  }
  const http = result.providerResponse?.httpStatus ?? 200;
  if (http >= 400) {
    return { posts: [], error: `Provider HTTP ${http}` };
  }
  return { posts: pickPosts(result.output).slice(0, PER_SUBREDDIT_LIMIT) };
}

async function fetchViaTikhub(
  subreddit: string
): Promise<{ posts: LoosePost[]; error?: string }> {
  const result = await monidRun(
    "tikhub",
    "/api/v1/reddit/app/fetch_subreddit_feed",
    {
      subreddit_name: subreddit,
      sort: "HOT",
    }
  );
  if (result.error) return { posts: [], error: result.error };
  if (result.status && result.status !== "COMPLETED") {
    return { posts: [], error: `Monid status ${result.status}` };
  }
  const http = result.providerResponse?.httpStatus ?? 200;
  if (http >= 400) {
    return { posts: [], error: `Provider HTTP ${http}` };
  }
  return { posts: pickPosts(result.output).slice(0, PER_SUBREDDIT_LIMIT) };
}

async function fetchOneSubreddit(
  feed: (typeof ALLOWED_REDDIT_SUBREDDITS)[number]
): Promise<{ events: UnifiedEvent[]; result: RedditFeedResult }> {
  try {
    let posts: LoosePost[] = [];
    let lastError: string | undefined;

    const lite = await fetchViaLitescrape(feed.subreddit);
    posts = lite.posts;
    lastError = lite.error;

    if (posts.length === 0) {
      const tik = await fetchViaTikhub(feed.subreddit);
      posts = tik.posts;
      lastError = tik.error || lastError;
    }

    const events: UnifiedEvent[] = [];
    for (const post of posts) {
      const event = normaliseMonidPost(post, feed.platform, feed.subreddit);
      if (event) events.push(event);
    }

    if (events.length === 0) {
      return {
        events: [],
        result: {
          platform: feed.platform,
          ok: false,
          count: 0,
          error: lastError || "empty feed",
          via: "monid",
        },
      };
    }

    return {
      events,
      result: {
        platform: feed.platform,
        ok: true,
        count: events.length,
        via: "monid",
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
        via: "monid",
      },
    };
  }
}

export async function fetchAllowlistedReddit(): Promise<{
  events: UnifiedEvent[];
  feeds: RedditFeedResult[];
}> {
  if (!hasMonidKey()) {
    return {
      events: [],
      feeds: ALLOWED_REDDIT_SUBREDDITS.map((f) => ({
        platform: f.platform,
        ok: false,
        count: 0,
        error: "MONID_API_KEY not set — add key from app.monid.ai/access/api-keys",
        via: "none" as const,
      })),
    };
  }

  const events: UnifiedEvent[] = [];
  const feeds: RedditFeedResult[] = [];

  // Sequential to keep Monid spend predictable on cron.
  for (const feed of ALLOWED_REDDIT_SUBREDDITS) {
    const { events: batch, result } = await fetchOneSubreddit(feed);
    events.push(...batch);
    feeds.push(result);
  }

  return { events, feeds };
}
