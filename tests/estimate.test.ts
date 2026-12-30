import { describe, expect, it } from "vitest";
import { calculateEstimate } from "../src/domain/estimate";
import type { PriceItem } from "../src/domain/types";

const catalog: PriceItem[] = [
  { id: "cab", projectType: "Kitchen remodel", name: "Cabinets", unit: "lf", unitPriceCents: 45000, wastePct: 0.1 },
  { id: "labor", projectType: "Kitchen remodel", name: "Install labor", unit: "day", unitPriceCents: 65000, wastePct: 0 },
];

describe("calculateEstimate", () => {
  it("applies waste, sums lines, and adds tax", () => {
    const totals = calculateEstimate(catalog, [
      { priceItemId: "cab", quantity: 10 },
      { priceItemId: "labor", quantity: 4 },
    ], 0.0825);

    expect(totals.lines[0]?.lineTotalCents).toBe(495000);
    expect(totals.lines[1]?.lineTotalCents).toBe(260000);
    expect(totals.subtotalCents).toBe(755000);
    expect(totals.taxCents).toBe(62288);
    expect(totals.totalCents).toBe(817288);
  });

  it("rejects unknown items and zero quantities", () => {
    expect(() => calculateEstimate(catalog, [{ priceItemId: "missing", quantity: 1 }], 0)).toThrow(/Unknown/);
    expect(() => calculateEstimate(catalog, [{ priceItemId: "cab", quantity: 0 }], 0)).toThrow(/Quantity/);
  });
});
