import type { MarketCategory } from "@/lib/classify-category";

export type CreateMarketCandidate = {
  conditionId: string;
  title: string;
  eventTitle: string | null;
  eventSlug: string | null;
  summary: string;
  category: MarketCategory;
  yesPrice: number | null;
  noPrice: number | null;
  volume24h: number | null;
  endAt: string | null;
  polymarketUrl: string | null;
  closed: boolean;
};
