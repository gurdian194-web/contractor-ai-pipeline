import type { EstimateLineInput, EstimateTotals, PriceItem } from "./types";

export function roundCents(value: number): number {
  return Math.round(value);
}

export function calculateEstimate(
  catalog: PriceItem[],
  lines: EstimateLineInput[],
  taxRate: number,
): EstimateTotals {
  if (taxRate < 0 || taxRate > 0.2) {
    throw new Error("Tax rate must be between 0 and 0.20.");
  }

  const byId = new Map(catalog.map((item) => [item.id, item]));
  const computed = lines.map((line) => {
    const item = byId.get(line.priceItemId);
    if (!item) throw new Error(`Unknown price item: ${line.priceItemId}`);
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
      throw new Error(`Quantity must be greater than zero for ${item.name}.`);
    }
    const billableQty = line.quantity * (1 + item.wastePct);
    const lineTotalCents = roundCents(billableQty * item.unitPriceCents);
    return {
      priceItemId: item.id,
      name: item.name,
      unit: item.unit,
      quantity: line.quantity,
      unitPriceCents: item.unitPriceCents,
      wastePct: item.wastePct,
      lineTotalCents,
    };
  });

  const subtotalCents = computed.reduce((sum, line) => sum + line.lineTotalCents, 0);
  const taxCents = roundCents(subtotalCents * taxRate);
  return {
    lines: computed,
    subtotalCents,
    taxRate,
    taxCents,
    totalCents: subtotalCents + taxCents,
  };
}

export function formatUsd(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}
