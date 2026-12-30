import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { formatUsd } from "../domain/estimate";
import type { EstimateTotals } from "../domain/types";

export interface EstimatePdfInput {
  companyName: string;
  companyPhone: string;
  companyEmail: string;
  companyCity: string;
  estimateNumber: string;
  clientName: string;
  clientEmail: string;
  projectType: string;
  scope: string;
  city: string;
  totals: EstimateTotals;
  issuedOn: string;
}

export async function renderEstimatePdf(input: EstimatePdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const ink = rgb(0.11, 0.1, 0.08);
  const copper = rgb(0.77, 0.36, 0.15);
  const muted = rgb(0.35, 0.32, 0.28);

  let y = 740;
  page.drawText(input.companyName, { x: 48, y, size: 20, font: bold, color: ink });
  y -= 18;
  page.drawText(`${input.companyCity}  ·  ${input.companyPhone}  ·  ${input.companyEmail}`, {
    x: 48, y, size: 9, font, color: muted,
  });
  y -= 28;
  page.drawRectangle({ x: 48, y, width: 516, height: 2, color: copper });
  y -= 28;
  page.drawText("FREE ESTIMATE", { x: 48, y, size: 12, font: bold, color: copper });
  page.drawText(input.estimateNumber, { x: 430, y, size: 12, font: bold, color: ink });
  y -= 22;
  page.drawText(`Prepared for ${input.clientName}`, { x: 48, y, size: 11, font, color: ink });
  y -= 16;
  page.drawText(`${input.clientEmail}  ·  ${input.city || "Service area"}  ·  ${input.issuedOn}`, {
    x: 48, y, size: 10, font, color: muted,
  });
  y -= 24;
  page.drawText(input.projectType || "Remodeling project", { x: 48, y, size: 13, font: bold, color: ink });
  y -= 16;
  const scope = input.scope || "Scope to be confirmed at the site visit.";
  for (const line of wrap(scope, 88).slice(0, 4)) {
    page.drawText(line, { x: 48, y, size: 10, font, color: ink });
    y -= 14;
  }

  y -= 12;
  page.drawText("Item", { x: 48, y, size: 9, font: bold, color: muted });
  page.drawText("Qty", { x: 330, y, size: 9, font: bold, color: muted });
  page.drawText("Rate", { x: 390, y, size: 9, font: bold, color: muted });
  page.drawText("Amount", { x: 480, y, size: 9, font: bold, color: muted });
  y -= 8;
  page.drawLine({ start: { x: 48, y }, end: { x: 564, y }, thickness: 0.6, color: rgb(0.8, 0.76, 0.7) });
  y -= 18;

  for (const line of input.totals.lines) {
    page.drawText(line.name.slice(0, 42), { x: 48, y, size: 10, font, color: ink });
    page.drawText(`${line.quantity} ${line.unit}`, { x: 330, y, size: 10, font, color: ink });
    page.drawText(formatUsd(line.unitPriceCents), { x: 390, y, size: 10, font, color: ink });
    page.drawText(formatUsd(line.lineTotalCents), { x: 480, y, size: 10, font, color: ink });
    y -= 16;
  }

  y -= 10;
  page.drawLine({ start: { x: 330, y }, end: { x: 564, y }, thickness: 0.6, color: rgb(0.8, 0.76, 0.7) });
  y -= 18;
  page.drawText("Subtotal", { x: 390, y, size: 10, font, color: ink });
  page.drawText(formatUsd(input.totals.subtotalCents), { x: 480, y, size: 10, font, color: ink });
  y -= 16;
  page.drawText(`Tax (${Math.round(input.totals.taxRate * 1000) / 10}%)`, { x: 390, y, size: 10, font, color: ink });
  page.drawText(formatUsd(input.totals.taxCents), { x: 480, y, size: 10, font, color: ink });
  y -= 18;
  page.drawText("Total", { x: 390, y, size: 12, font: bold, color: ink });
  page.drawText(formatUsd(input.totals.totalCents), { x: 480, y, size: 12, font: bold, color: copper });

  y -= 40;
  const notes = [
    "This is a free planning estimate, not a contract. Final pricing is confirmed after the site visit.",
    "Allowances cover standard materials. Hidden conditions, permits, and owner selections can change the total.",
    "Thank you for considering us for the work.",
  ];
  for (const note of notes) {
    page.drawText(note, { x: 48, y, size: 9, font, color: muted });
    y -= 13;
  }

  return doc.save();
}

function wrap(text: string, width: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > width) {
      if (current) lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
