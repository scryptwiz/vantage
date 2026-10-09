const CATEGORIES = [
  "politics",
  "sport",
  "crypto",
  "esport",
  "iran",
  "finance",
  "geopolitics",
  "tech",
  "culture",
  "economy",
  "weather",
  "mentions",
  "art",
  "more",
] as const;

export type MarketCategory = (typeof CATEGORIES)[number];

export const MARKET_CATEGORIES: MarketCategory[] = [...CATEGORIES];

export const CATEGORY_LABELS: Record<MarketCategory, string> = {
  politics: "Politics",
  sport: "Sport",
  crypto: "Crypto",
  esport: "Esport",
  iran: "Iran",
  finance: "Finance",
  geopolitics: "Geopolitics",
  tech: "Tech",
  culture: "Culture",
  economy: "Economy",
  weather: "Weather",
  mentions: "Mentions",
  art: "Art",
  more: "More",
};

/** Most specific first, so a row badge prefers Iran over Politics. */
const PRIMARY_ORDER: MarketCategory[] = [
  "iran",
  "esport",
  "weather",
  "art",
  "mentions",
  "crypto",
  "finance",
  "economy",
  "tech",
  "geopolitics",
  "culture",
  "sport",
  "politics",
];

const TAG_TO_CATEGORY: Record<string, MarketCategory> = {
  politics: "politics",
  sports: "sport",
  sport: "sport",
  crypto: "crypto",
  "crypto-prices": "crypto",
  esports: "esport",
  esport: "esport",
  iran: "iran",
  "israel-x-iran": "iran",
  "iranian-leadership-regime": "iran",
  "trump-iran": "iran",
  "us-iran": "iran",
  finance: "finance",
  "finance-updown": "finance",
  geopolitics: "geopolitics",
  "macro-geopolitics": "geopolitics",
  tech: "tech",
  "big-tech": "tech",
  culture: "culture",
  "pop-culture": "culture",
  economy: "economy",
  "economic-policy": "economy",
  weather: "weather",
  mentions: "mentions",
  "mention-markets": "mentions",
  art: "art",
};

/** Gamma tag used when a filter should load that Polymarket category directly. */
const CATEGORY_TAG_SLUG: Partial<Record<MarketCategory, string>> = {
  politics: "politics",
  sport: "sports",
  crypto: "crypto",
  esport: "esports",
  iran: "iran",
  finance: "finance",
  geopolitics: "geopolitics",
  tech: "tech",
  culture: "pop-culture",
  economy: "economy",
  weather: "weather",
  mentions: "mention-markets",
  art: "art",
};

export function categoryTagSlug(category: MarketCategory): string | null {
  return CATEGORY_TAG_SLUG[category] ?? null;
}

const LEGACY_CATEGORY: Record<string, MarketCategory> = {
  macro: "economy",
  ai: "tech",
  other: "more",
  climate: "weather",
  sports: "sport",
  esports: "esport",
};

type TagLike = string | { label?: string; slug?: string };

function norm(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function tagTokens(tags: TagLike[] | undefined): string[] {
  if (!tags?.length) return [];
  const out: string[] = [];
  for (const tag of tags) {
    if (typeof tag === "string") {
      if (tag.trim()) out.push(tag);
      continue;
    }
    if (tag.slug?.trim()) out.push(tag.slug);
    if (tag.label?.trim()) out.push(tag.label);
  }
  return out;
}

export function categoriesFromTags(tokens: string[]): MarketCategory[] {
  const found = new Set<MarketCategory>();
  for (const token of tokens) {
    const cat = TAG_TO_CATEGORY[norm(token)];
    if (cat) found.add(cat);
  }
  if (found.size === 0) return ["more"];
  // Esport is its own Polymarket category; don't also file those events under Sport.
  if (found.has("esport")) found.delete("sport");
  return PRIMARY_ORDER.filter((category) => found.has(category));
}

const KEYWORD_RULES: { category: MarketCategory; patterns: RegExp[] }[] = [
  { category: "iran", patterns: [/\biran\b/i] },
  {
    category: "esport",
    patterns: [/esport|dota|valorant|counter-strike|league of legends|\bcs2\b/i],
  },
  {
    category: "weather",
    patterns: [/temperature|hurricane|weather|hottest year/i],
  },
  { category: "art", patterns: [/\bart\b|banksy|mural|exhibition/i] },
  {
    category: "mentions",
    patterns: [/what will .{0,40} say|tweet|mentions/i],
  },
  {
    category: "crypto",
    patterns: [/bitcoin|\bbtc\b|ethereum|\beth\b|solana|crypto|token/i],
  },
  {
    category: "finance",
    patterns: [/\bipo\b|nasdaq|s&p|earnings|crude oil|stock/i],
  },
  {
    category: "economy",
    patterns: [/fed\b|fomc|inflation|\bcpi\b|\bgdp\b|recession|rate cut|unemployment/i],
  },
  {
    category: "tech",
    patterns: [/apple|google|microsoft|nvidia|openai|semiconductor|\bai\b/i],
  },
  {
    category: "geopolitics",
    patterns: [/ukraine|russia|china|taiwan|israel|gaza|nato|sanction/i],
  },
  {
    category: "culture",
    patterns: [/oscar|grammy|box office|celebrity|taylor swift|movie/i],
  },
  {
    category: "sport",
    patterns: [/\bnfl\b|\bnba\b|\bmlb\b|\bnhl\b|premier league|champions league|world cup/i],
  },
  {
    category: "politics",
    patterns: [/election|president|senate|congress|democrat|republican|nominee|ballot/i],
  },
];

function classifyByKeywords(headline: string): MarketCategory {
  for (const rule of KEYWORD_RULES) {
    if (rule.patterns.some((pattern) => pattern.test(headline))) {
      return rule.category;
    }
  }
  return "more";
}

export function categoriesForEvent(
  title: string,
  tags?: TagLike[]
): MarketCategory[] {
  if (tags?.length) return categoriesFromTags(tagTokens(tags));
  return [classifyByKeywords(title)];
}

export function classifyCategory(
  headline: string,
  keywords: string[] = []
): MarketCategory {
  if (keywords.length > 0) {
    return categoriesFromTags(keywords)[0] ?? "more";
  }
  return classifyByKeywords(headline);
}

export function categoryLabel(category: string): string {
  if ((MARKET_CATEGORIES as string[]).includes(category)) {
    return CATEGORY_LABELS[category as MarketCategory];
  }
  const legacy = LEGACY_CATEGORY[category];
  if (legacy) return CATEGORY_LABELS[legacy];
  return category;
}

export function coerceCategory(raw: string | null | undefined): MarketCategory {
  if (raw && (MARKET_CATEGORIES as string[]).includes(raw)) {
    return raw as MarketCategory;
  }
  if (raw && LEGACY_CATEGORY[raw]) return LEGACY_CATEGORY[raw];
  return "more";
}
