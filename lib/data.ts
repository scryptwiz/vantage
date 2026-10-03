import briefingsJson from "@/data/briefings.json";
import eventsJson from "@/data/events.json";
import intelligenceJson from "@/data/intelligence.json";
import landingJson from "@/data/landing.json";
import navJson from "@/data/nav.json";
import tapeJson from "@/data/tape.json";
import type {
  EventBriefing,
  EventIntelligence,
  LandingContent,
  MarketEvent,
  NavData,
  SectorId,
  TapeItem,
} from "@/types/market";

const events = eventsJson as MarketEvent[];
const briefings = briefingsJson as EventBriefing[];
const intelligence = intelligenceJson as Record<string, EventIntelligence>;
const landing = landingJson as LandingContent;
const nav = navJson as NavData;
const tape = tapeJson as TapeItem[];

export function getNav(): NavData {
  return nav;
}

export function getTape(): TapeItem[] {
  return tape;
}

export function getLanding(): LandingContent {
  return landing;
}

export function getEvents(sector: SectorId = "all"): MarketEvent[] {
  const list =
    sector === "all" ? events : events.filter((event) => event.sector === sector);
  return [...list].sort((a, b) => b.divergence - a.divergence);
}

export function getEvent(id: string): MarketEvent | undefined {
  return events.find((event) => event.id === id);
}

export function getBriefing(eventId: string): EventBriefing | undefined {
  return briefings.find((briefing) => briefing.eventId === eventId);
}

export function getIntelligence(
  eventId: string
): EventIntelligence | undefined {
  return intelligence[eventId];
}

export function formatPct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function formatPoints(value: number): string {
  return `${(value * 100).toFixed(0)} pts`;
}

export function formatUsdCompact(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatRelativeTime(iso: string): string {
  const delta = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(1, Math.round(delta / 60000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}
