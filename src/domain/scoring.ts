import type { QualificationAnswers, ScoreBand, ScoreResult } from "./types";

const SERVICE_ZIPS = new Set([
  "78701", "78702", "78703", "78704", "78705", "78721", "78722", "78723",
  "78731", "78741", "78745", "78746", "78748", "78749", "78751", "78752",
  "78756", "78757", "78758", "78759",
]);

const BUDGET_VALUE_CENTS: Record<string, number> = {
  under_5k: 350000,
  "5_15k": 1000000,
  "15_40k": 2750000,
  "40k_plus": 5500000,
};

export function normalizeBudget(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const text = raw.toLowerCase().replace(/,/g, "");
  if (text === "under_5k" || text === "5_15k" || text === "15_40k" || text === "40k_plus") return text;
  if (/(under|below|less than)\s*\$?\s*5\s*k|under\s*\$?\s*5,?000/.test(text)) return "under_5k";
  if (/\$?\s*5\s*k?\s*[-–to]+\s*\$?\s*15\s*k|5_15k/.test(text)) return "5_15k";
  if (/\$?\s*15\s*k?\s*[-–to]+\s*\$?\s*40\s*k|15_40k/.test(text)) return "15_40k";
  if (/\$?\s*40\s*k\s*\+|40k_plus|\$?\s*40,?000\s*\+|over\s*\$?\s*40\s*k|above\s*\$?\s*40/.test(text)) return "40k_plus";

  const amount = text.match(/\$\s*(\d+(?:\.\d+)?)\s*(k)?/) || text.match(/\b(\d+(?:\.\d+)?)\s*k\b/) || text.match(/budget[^0-9$]{0,16}(\d+(?:\.\d+)?)\s*(k)?/);
  if (!amount) return null;
  let value = Number(amount[1]);
  if (amount[2] === "k" || value < 1000) value *= 1000;
  if (value < 5000) return "under_5k";
  if (value < 15000) return "5_15k";
  if (value < 40000) return "15_40k";
  return "40k_plus";
}

export function normalizeTimeline(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const text = raw.toLowerCase();
  if (/just looking|browsing|someday|no rush|research/.test(text)) return "looking";
  if (/asap|urgent|this week|immediately|2 weeks|two weeks|soon/.test(text)) return "asap";
  if (/1\s*[-–to]+\s*2 month|next month|within a month|couple of months|30 days|6 weeks/.test(text)) return "1_2_months";
  if (/3\+|3 month|few months|this year|spring|summer|fall/.test(text)) return "3_plus";
  return text.slice(0, 80);
}

export function scoreLead(answers: QualificationAnswers, serviceZips: Set<string> = SERVICE_ZIPS): ScoreResult {
  let points = 0;
  const reasons: string[] = [];

  if (answers.homeowner === true) {
    points += 25;
    reasons.push("Homeowner can approve the work.");
  } else if (answers.homeowner === false) {
    points -= 15;
    reasons.push("Not the homeowner, so the decision may stall.");
  } else {
    reasons.push("Homeowner status is still unknown.");
  }

  const budget = normalizeBudget(answers.budgetRange);
  if (budget === "40k_plus") {
    points += 30;
    reasons.push("Budget is $40k or more.");
  } else if (budget === "15_40k") {
    points += 25;
    reasons.push("Budget sits in the $15k–$40k range.");
  } else if (budget === "5_15k") {
    points += 15;
    reasons.push("Budget is $5k–$15k.");
  } else if (budget === "under_5k") {
    points += 5;
    reasons.push("Budget is under $5k.");
  } else {
    reasons.push("Budget range is missing.");
  }

  const timeline = normalizeTimeline(answers.timeline);
  if (timeline === "asap") {
    points += 25;
    reasons.push("Timeline is immediate.");
  } else if (timeline === "1_2_months") {
    points += 18;
    reasons.push("They want to start within two months.");
  } else if (timeline === "3_plus") {
    points += 8;
    reasons.push("Start date is three or more months out.");
  } else if (timeline === "looking") {
    reasons.push("They are still browsing.");
  }

  if (answers.projectType && answers.projectType.trim().length > 1) {
    points += 5;
  }
  if (answers.scope && answers.scope.trim().length >= 24) {
    points += 10;
    reasons.push("Scope is specific enough to estimate.");
  }

  const zip = answers.zip?.trim();
  if (zip && serviceZips.has(zip)) {
    points += 10;
    reasons.push(`ZIP ${zip} is inside the service area.`);
  } else if (zip) {
    points -= 5;
    reasons.push(`ZIP ${zip} is outside the usual service area.`);
  } else if (answers.city) {
    points += 4;
  }

  points = Math.max(0, Math.min(100, points));
  const band: ScoreBand = points >= 70 ? "hot" : points >= 45 ? "warm" : "cold";
  const estimatedValueCents = budget ? (BUDGET_VALUE_CENTS[budget] ?? 0) : 0;

  return {
    band,
    points,
    rationale: reasons.slice(0, 3).join(" "),
    estimatedValueCents,
  };
}

export function missingQualificationFields(answers: QualificationAnswers): string[] {
  const missing: string[] = [];
  if (!answers.projectType) missing.push("projectType");
  if (!answers.scope) missing.push("scope");
  if (!answers.budgetRange) missing.push("budgetRange");
  if (!answers.timeline) missing.push("timeline");
  if (!answers.city && !answers.zip) missing.push("location");
  if (answers.homeowner === null || answers.homeowner === undefined) missing.push("homeowner");
  return missing;
}
