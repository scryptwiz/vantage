import { XMLParser } from "fast-xml-parser";

export type LiveNewsItem = {
  id: string;
  headline: string;
  summary: string;
  news_url: string | null;
  news_platform: string;
  published_at: string | null;
  similarity: number;
};

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
});

type RssItem = {
  title?: string;
  description?: string;
  link?: string | { "@_href"?: string; "#text"?: string };
  pubDate?: string;
  source?: string | { "#text"?: string };
};

function linkOf(item: RssItem): string {
  if (typeof item.link === "string") return item.link;
  if (item.link?.["@_href"]) return item.link["@_href"];
  if (item.link?.["#text"]) return item.link["#text"];
  return "";
}

function asItems(channel: unknown): RssItem[] {
  if (!channel || typeof channel !== "object") return [];
  const c = channel as { item?: RssItem | RssItem[] };
  const raw = c.item;
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

function stripHtml(value: string): string {
  return value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function sourceOf(item: RssItem): string {
  if (typeof item.source === "string") return item.source;
  if (item.source?.["#text"]) return item.source["#text"];
  return "google_news";
}

/**
 * On-demand Google News RSS search (no API key).
 * Fail soft: returns [] on network/parse errors.
 */
export async function searchGoogleNews(
  query: string,
  opts?: { limit?: number; whenDays?: number }
): Promise<LiveNewsItem[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const limit = Math.min(Math.max(opts?.limit ?? 4, 1), 8);
  const whenDays = opts?.whenDays
    ? Math.min(30, Math.max(1, Math.round(opts.whenDays)))
    : null;
  const searchQ =
    whenDays && !/\bwhen:\d+[dhwm]\b/i.test(q)
      ? `${q} when:${whenDays}d`
      : q;

  const url = new URL("https://news.google.com/rss/search");
  url.searchParams.set("q", searchQ);
  url.searchParams.set("hl", "en-US");
  url.searchParams.set("gl", "US");
  url.searchParams.set("ceid", "US:en");

  try {
    const res = await fetch(url.toString(), {
      headers: {
        Accept: "application/rss+xml, application/xml, text/xml, */*",
        "User-Agent":
          "VantagePredictionMarket/1.0 (intel-news; contact=local-dev)",
      },
      signal: AbortSignal.timeout(7_000),
      next: { revalidate: 0 },
    });
    if (!res.ok) return [];

    const xml = await res.text();
    const doc = parser.parse(xml) as { rss?: { channel?: unknown } };
    const items = asItems(doc.rss?.channel);
    const out: LiveNewsItem[] = [];

    for (const item of items) {
      const headline = item.title?.trim();
      if (!headline) continue;
      const urlLink = linkOf(item);
      const summary = stripHtml(item.description ?? headline).slice(0, 400);
      const id = `gnews:${Buffer.from(`${headline}|${urlLink}`).toString("base64url").slice(0, 32)}`;
      out.push({
        id,
        headline,
        summary,
        news_url: urlLink || null,
        news_platform: sourceOf(item),
        published_at: item.pubDate
          ? new Date(item.pubDate).toISOString()
          : null,
        similarity: 0.55,
      });
      if (out.length >= limit) break;
    }

    return out;
  } catch {
    return [];
  }
}

export async function searchGoogleNewsQueries(
  queries: string[],
  opts?: { perQuery?: number; maxTotal?: number; whenDays?: number }
): Promise<LiveNewsItem[]> {
  const perQuery = opts?.perQuery ?? 3;
  const maxTotal = opts?.maxTotal ?? 8;
  const seen = new Set<string>();
  const out: LiveNewsItem[] = [];

  const batches = await Promise.all(
    queries.slice(0, 4).map((q) =>
      searchGoogleNews(q, { limit: perQuery, whenDays: opts?.whenDays })
    )
  );
  for (const batch of batches) {
    for (const item of batch) {
      const key = item.headline.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
      if (out.length >= maxTotal) return out;
    }
  }

  return out;
}
