import type { TargetVenue } from "@/lib/proposed-markets";
import type { NewsGap } from "@/lib/radar";

export type CreateGapCandidate = NewsGap;

export type CreateDraft = {
  question: string;
  resolutionNotes: string;
  targetVenue: TargetVenue;
  endAt: string;
  source: CreateGapCandidate | null;
};
