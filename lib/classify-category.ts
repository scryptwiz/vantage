const CATEGORIES = [
  "politics",
  "macro",
  "tech",
  "ai",
  "crypto",
  "geopolitics",
  "other",
] as const;

export type MarketCategory = (typeof CATEGORIES)[number];

const RULES: { category: MarketCategory; patterns: RegExp[] }[] = [
  {
    category: "ai",
    patterns: [
      /\bai\b/i,
      /artificial intelligence/i,
      /openai|anthropic|gemini|llm|chatgpt|grok/i,
      /model release|agi\b/i,
    ],
  },
  {
    category: "crypto",
    patterns: [
      /bitcoin|btc|ethereum|eth\b|solana|crypto|token|defi|nft/i,
      /binance|coinbase|stablecoin/i,
    ],
  },
  {
    category: "geopolitics",
    patterns: [
      /ukraine|russia|china|taiwan|israel|gaza|iran|war|sanction|nato|missile/i,
      /geopolit/i,
    ],
  },
  {
    category: "macro",
    patterns: [
      /fed\b|fomc|rate cut|interest rate|inflation|cpi|gdp|recession|treasury|jobs report/i,
      /ecb|boe\b|macro|unemployment/i,
    ],
  },
  {
    category: "tech",
    patterns: [
      /apple|google|microsoft|meta|amazon|tesla|nvidia|ipo|semiconductor|chip/i,
      /tech|software|startup/i,
    ],
  },
  {
    category: "politics",
    patterns: [
      /election|president|senate|congress|parliament|democrat|republican|nominee|primary|vote|ballot|trump|biden|harris|pm\b|minister/i,
      /politics|governor|mayor/i,
    ],
  },
];

export function classifyCategory(
  headline: string,
  keywords: string[] = []
): MarketCategory {
  const haystack = `${headline} ${keywords.join(" ")}`.toLowerCase();
  for (const rule of RULES) {
    if (rule.patterns.some((re) => re.test(haystack))) {
      return rule.category;
    }
  }
  return "other";
}

export const MARKET_CATEGORIES: MarketCategory[] = [...CATEGORIES];
