import { missingQualificationFields, normalizeBudget, normalizeTimeline } from "./scoring";
import type { QualificationAnswers } from "./types";

const PROJECTS: Array<[RegExp, string]> = [
  [/kitchen/i, "Kitchen remodel"],
  [/bath/i, "Bathroom remodel"],
  [/roof/i, "Roof replacement"],
  [/addition|add[- ]on/i, "Home addition"],
  [/deck|patio/i, "Deck or patio"],
  [/basement/i, "Basement finish"],
  [/floor/i, "Flooring"],
  [/window/i, "Window replacement"],
  [/siding/i, "Siding"],
  [/whole[- ]home|full remodel/i, "Whole-home remodel"],
];

export function extractAnswers(text: string, current: QualificationAnswers): QualificationAnswers {
  const next: QualificationAnswers = { ...current };
  const trimmed = text.trim();

  if (!next.projectType) {
    const hit = PROJECTS.find(([pattern]) => pattern.test(trimmed));
    if (hit) next.projectType = hit[1];
  }

  if (!next.budgetRange) {
    const budget = normalizeBudget(trimmed);
    if (budget) next.budgetRange = budget;
  }

  if (!next.timeline) {
    const timeline = normalizeTimeline(trimmed);
    if (timeline && timeline !== trimmed.toLowerCase().slice(0, 80)) next.timeline = timeline;
    else if (/asap|week|month|looking|spring|summer|fall|soon/i.test(trimmed)) {
      next.timeline = normalizeTimeline(trimmed);
    }
  }

  const zip = trimmed.match(/\b(\d{5})\b/);
  if (zip && !next.zip) next.zip = zip[1];

  if (!next.city) {
    const city = trimmed.match(/\b(Austin|Round Rock|Cedar Park|Pflugerville|Georgetown|Dallas|Houston|San Antonio)\b/i);
    if (city) next.city = city[1];
  }

  if (next.homeowner === null || next.homeowner === undefined) {
    if (/\b(yes|yep|i own|homeowner|we own)\b/i.test(trimmed) && /own|homeowner|yes|yep/i.test(trimmed)) {
      if (/\b(no|not|rent)\b/i.test(trimmed) && !/\byes\b/i.test(trimmed)) next.homeowner = false;
      else if (/\b(yes|own|homeowner)\b/i.test(trimmed)) next.homeowner = true;
    } else if (/\b(no|rent|tenant|landlord)\b/i.test(trimmed)) {
      next.homeowner = false;
    }
  }

  const missing = missingQualificationFields(current);
  if (!next.scope && ((missing[0] === "scope" && trimmed.length >= 8) || trimmed.length >= 40)) {
    next.scope = trimmed.slice(0, 500);
  }

  return next;
}

const QUESTIONS: Record<string, string> = {
  projectType: "What kind of project is this — kitchen, bath, roof, addition, or something else?",
  scope: "Tell me a bit about the scope. What rooms, rough size, and what you want changed?",
  budgetRange: "What budget range are you working with? For example under $5k, $5–15k, $15–40k, or $40k+.",
  timeline: "When would you like the work to start — as soon as possible, in the next couple of months, or later?",
  location: "What city or ZIP is the home in?",
  homeowner: "Are you the homeowner?",
};

export function nextQualifierPrompt(answers: QualificationAnswers): string | null {
  const missing = missingQualificationFields(answers);
  const field = missing[0];
  return field ? QUESTIONS[field] ?? null : null;
}

export function greeting(companyName: string): string {
  return `Hi, I'm the project assistant for ${companyName}. I can take a few details and get you a free estimate. What project are you planning?`;
}
