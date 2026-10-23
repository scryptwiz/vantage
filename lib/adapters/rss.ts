import { XMLParser } from "fast-xml-parser";
import { contentHash } from "@/lib/hash";
import type { UnifiedEvent } from "@/types/unified-event";

/** Public feeds only — allowlist for prediction-market verticals. */
export const ALLOWED_RSS_FEEDS = [
  {
    platform: "bbc_world",
    url: "https://feeds.bbci.co.uk/news/world/rss.xml",
  },
  {
    platform: "bbc_business",
    url: "https://feeds.bbci.co.uk/news/business/rss.xml",
  },
  {
    platform: "bbc_politics",
    url: "https://feeds.bbci.co.uk/news/politics/rss.xml",
  },
  {
    platform: "bbc_tech",
    url: "https://feeds.bbci.co.uk/news/technology/rss.xml",
  },
  {
    platform: "bbc_science",
    url: "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml",
  },
  {
    platform: "bbc_sport",
    url: "https://feeds.bbci.co.uk/sport/rss.xml",
  },
  {
    platform: "guardian_world",
    url: "https://www.theguardian.com/world/rss",
  },
  {
    platform: "guardian_us",
    url: "https://www.theguardian.com/us-news/rss",
  },
  {
    platform: "nyt_politics",
    url: "https://rss.nytimes.com/services/xml/rss/nyt/Politics.xml",
  },
  {
    platform: "politico",
    url: "https://www.politico.com/rss/politics08.xml",
  },
  {
    platform: "coindesk",
    url: "https://www.coindesk.com/arc/outboundfeeds/rss/",
  },
  {
    platform: "cointelegraph",
    url: "https://cointelegraph.com/rss",
  },
  {
    platform: "espn",
    url: "https://www.espn.com/espn/rss/news",
  },
] as const;

const USER_AGENT =
  "VantageBot/1.0 (+https://github.com; prediction-market news ingest)";

const FEED_CONCURRENCY = 3;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
});

type RssItem = {
  title?: string;
  description?: string;
  link?: string | { "@_href"?: string; "#text"?: string };
  pubDate?: string;
  published?: string;
  updated?: string;
  guid?: string | { "#text"?: string };
  "content:encoded"?: string;
};

export type RssFeedResult = {
  platform: string;
  ok: boolean;
  count: number;
  error?: string;
};

function linkOf(item: RssItem): string {
  if (typeof item.link === "string") return item.link;
  if (item.link?.["@_href"]) return item.link["@_href"];
  if (item.link?.["#text"]) return item.link["#text"];
  if (typeof item.guid === "string") return item.guid;
  if (item.guid?.["#text"]) return item.guid["#text"];
  return "";
}

function asItems(channel: unknown): RssItem[] {
  if (!channel || typeof channel !== "object") return [];
  const c = channel as { item?: RssItem | RssItem[]; entry?: RssItem | RssItem[] };
  const raw = c.item ?? c.entry;
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

export function normaliseRssItem(
  item: RssItem,
  platform: string
): UnifiedEvent | null {
  const headline = item.title?.trim();
  if (!headline) return null;
  const url = linkOf(item);
  const body = stripHtml(
    item["content:encoded"] ?? item.description ?? headline
  );
  const published =
    item.pubDate ?? item.published ?? item.updated ?? new Date().toISOString();
  const now = new Date().toISOString();
  let publishedIso: string;
  try {
    publishedIso = new Date(published).toISOString();
  } catch {
    publishedIso = now;
  }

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
      url: url || `urn:rss:${platform}:${contentHash(headline, platform)}`,
    },
    content_hash: contentHash(headline, platform),
  };
}

async function fetchOneFeed(
  feed: (typeof ALLOWED_RSS_FEEDS)[number]
): Promise<{ events: UnifiedEvent[]; result: RssFeedResult }> {
  try {
    const res = await fetch(feed.url, {
      headers: {
        Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
        "User-Agent": USER_AGENT,
      },
      next: { revalidate: 0 },
    });
    if (!res.ok) {
      return {
        events: [],
        result: {
          platform: feed.platform,
          ok: false,
          count: 0,
          error: `HTTP ${res.status}`,
        },
      };
    }
    const xml = await res.text();
    const doc = parser.parse(xml) as {
      rss?: { channel?: unknown };
      feed?: unknown;
    };
    const channel = doc.rss?.channel ?? doc.feed;
    const events: UnifiedEvent[] = [];
    for (const item of asItems(channel)) {
      const event = normaliseRssItem(item, feed.platform);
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

export async function fetchAllowlistedRss(): Promise<{
  events: UnifiedEvent[];
  feeds: RssFeedResult[];
}> {
  const events: UnifiedEvent[] = [];
  const feeds: RssFeedResult[] = [];
  const list = [...ALLOWED_RSS_FEEDS];

  for (let i = 0; i < list.length; i += FEED_CONCURRENCY) {
    const batch = list.slice(i, i + FEED_CONCURRENCY);
    const settled = await Promise.all(batch.map(fetchOneFeed));
    for (const { events: batchEvents, result } of settled) {
      events.push(...batchEvents);
      feeds.push(result);
    }
  }

  return { events, feeds };
}
