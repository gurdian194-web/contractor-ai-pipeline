export const STAGES = [
  "new",
  "qualified",
  "estimate_sent",
  "visit_booked",
  "won",
  "lost",
] as const;

export type Stage = (typeof STAGES)[number];
export type ScoreBand = "hot" | "warm" | "cold";
export type LeadSource = "form" | "chat" | "email" | "whatsapp" | "manual" | "seed";

export interface QualificationAnswers {
  projectType?: string | null;
  scope?: string | null;
  budgetRange?: string | null;
  timeline?: string | null;
  city?: string | null;
  zip?: string | null;
  homeowner?: boolean | null;
}

export interface ScoreResult {
  band: ScoreBand;
  points: number;
  rationale: string;
  estimatedValueCents: number;
}

export interface PriceItem {
  id: string;
  projectType: string;
  name: string;
  unit: string;
  unitPriceCents: number;
  wastePct: number;
}

export interface EstimateLineInput {
  priceItemId: string;
  quantity: number;
}

export interface EstimateLine {
  priceItemId: string;
  name: string;
  unit: string;
  quantity: number;
  unitPriceCents: number;
  wastePct: number;
  lineTotalCents: number;
}

export interface EstimateTotals {
  lines: EstimateLine[];
  subtotalCents: number;
  taxRate: number;
  taxCents: number;
  totalCents: number;
}

export interface FollowUpPlanItem {
  step: number;
  dayOffset: number;
  dueAt: string;
}

export interface FollowUpState {
  stage: Stage;
  followupStopped: boolean;
  lastInboundAt: string | null;
  lastOutboundAt: string | null;
  sequenceStartedAt: string;
  sentSteps: number[];
  now: string;
  dayOffsets: number[];
}

export type FollowUpDecision =
  | { action: "send"; step: number; dayOffset: number }
  | { action: "wait"; nextDueAt: string | null }
  | { action: "stop"; reason: "replied" | "closed" | "complete" };
