export type VenueId = "polymarket" | "kalshi" | "opinion";

export type SectorId =
  | "all"
  | "politics"
  | "macro"
  | "crypto"
  | "geopolitics"
  | "tech"
  | "climate";

export interface VenueQuote {
  venue: VenueId;
  label: string;
  yesPrice: number;
  noPrice: number;
  volume24h: number;
  liquidity: number;
  spread: number;
  takerFee: number;
  resolutionConditions: string;
  contractId: string;
}

export interface MarketEvent {
  id: string;
  title: string;
  summary: string;
  sector: Exclude<SectorId, "all">;
  entities: string[];
  venues: VenueQuote[];
  consensus: number;
  divergence: number;
  volume24h: number;
  updatedAt: string;
  resolutionDate: string;
}

export interface BriefingCitation {
  source: string;
  url: string;
  publishedAt: string;
}

export interface EventBriefing {
  eventId: string;
  headline: string;
  paragraphs: string[];
  citations: BriefingCitation[];
  movedPoints: number;
  direction: "up" | "down";
}

export interface NavSector {
  id: SectorId;
  label: string;
}

export interface NavData {
  sectors: NavSector[];
}

export interface TapeItem {
  id: string;
  eventId: string;
  label: string;
  change: number;
  venue: VenueId;
}

export type MatchClass = "equivalent" | "related" | "uncertain" | "different";
export type OpportunityVerdict =
  | "actionable"
  | "research"
  | "false_signal"
  | "quiet"
  | "related";

export interface EventIntelligence {
  match: MatchClass;
  matchNote: string;
  verdict: OpportunityVerdict;
  hook: string;
  afterCosts: string;
  leadingVenue: VenueId;
  actionLabel: string;
  actionHref: string;
}

export interface LandingGap {
  id: string;
  teaser: string;
  question: string;
  reveal: string;
  verdict: OpportunityVerdict;
  href: string;
  spread: string;
}

export interface LandingContent {
  brand: string;
  headline: string;
  support: string;
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
  promise: string;
  gaps: LandingGap[];
  loop: string[];
}
