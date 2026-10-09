import { XMLParser } from "fast-xml-parser";
import { contentHash } from "@/lib/hash";
import type { UnifiedEvent } from "@/types/unified-event";

/** Public feeds only — keep this allowlist tight. */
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
    platform: "guardian_world",
    url: "https://www.theguardian.com/world/rss",
  },
] as const;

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

  return {
    id: crypto.randomUUID(),
    source_type: "news",
    source_platform: platform,
    headline,
    summary: body.slice(0, 300),
    body_text: body,
    published_at: new Date(published).toISOString(),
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

export async function fetchAllowlistedRss(): Promise<UnifiedEvent[]> {
  const events: UnifiedEvent[] = [];

  for (const feed of ALLOWED_RSS_FEEDS) {
    const res = await fetch(feed.url, {
      headers: { Accept: "application/rss+xml, application/xml, text/xml" },
      next: { revalidate: 0 },
    });
    if (!res.ok) {
      throw new Error(`RSS fetch failed ${feed.platform}: ${res.status}`);
    }
    const xml = await res.text();
    const doc = parser.parse(xml) as {
      rss?: { channel?: unknown };
      feed?: unknown;
    };
    const channel = doc.rss?.channel ?? doc.feed;
    for (const item of asItems(channel)) {
      const event = normaliseRssItem(item, feed.platform);
      if (event) events.push(event);
    }
  }

  return events;
}
