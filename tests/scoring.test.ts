import { describe, expect, it } from "vitest";
import { missingQualificationFields, normalizeBudget, normalizeTimeline, scoreLead } from "../src/domain/scoring";

describe("scoreLead", () => {
  it("marks a ready homeowner with budget and urgency as hot", () => {
    const result = scoreLead({
      projectType: "Kitchen remodel",
      scope: "Full kitchen gut, about 180 square feet, new cabinets and island.",
      budgetRange: "40k_plus",
      timeline: "asap",
      city: "Austin",
      zip: "78704",
      homeowner: true,
    });
    expect(result.band).toBe("hot");
    expect(result.points).toBeGreaterThanOrEqual(70);
    expect(result.rationale.length).toBeGreaterThan(10);
    expect(result.estimatedValueCents).toBe(5500000);
  });

  it("marks a renter who is just looking as cold", () => {
    const result = scoreLead({
      projectType: "Bathroom remodel",
      scope: "Maybe update later",
      budgetRange: "under_5k",
      timeline: "just looking",
      city: "Austin",
      zip: "78701",
      homeowner: false,
    });
    expect(result.band).toBe("cold");
    expect(result.points).toBeLessThan(45);
  });

  it("marks a mid-range planned project as warm", () => {
    const result = scoreLead({
      projectType: "Deck or patio",
      scope: "Replace deck",
      budgetRange: "5_15k",
      timeline: "3 months",
      city: "Austin",
      zip: "78745",
      homeowner: true,
    });
    expect(result.band).toBe("warm");
  });

  it("normalizes a couple-of-months start window", () => {
    expect(normalizeTimeline("We want to start in the next couple of months.")).toBe("1_2_months");
  });

  it("reads a dollar budget without treating a ZIP as money", () => {
    expect(normalizeBudget("Budget around $22k. Home is in 78745.")).toBe("15_40k");
    expect(normalizeBudget("about $45k")).toBe("40k_plus");
  });

  it("lists the qualification fields still missing", () => {
    expect(missingQualificationFields({ projectType: "Roof replacement" })).toEqual([
      "scope",
      "budgetRange",
      "timeline",
      "location",
      "homeowner",
    ]);
  });
});
