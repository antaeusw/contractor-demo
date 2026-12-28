import { z } from "zod";
import { buildQuote, type QuoteLine } from "./quote";

// An estimate is two quotes: a low one and a high one. Used by the pages and the server.
const amount = z.number().min(0).max(1_000_000);
const hours = z.number().min(0).max(10_000);
const percent = z.number().min(0).max(100);

export const estimateSchema = z
  .object({
    materialsLow: amount,
    materialsHigh: amount,
    setupHours: hours,
    labourLow: hours,
    labourHigh: hours,
    hourlyRate: amount,
    materialsHandlingPercent: percent,
    ohpPercent: percent,
    ivaPercent: z.union([z.literal(21), z.literal(10)]),
  })
  .refine((value) => value.materialsLow <= value.materialsHigh && value.labourLow <= value.labourHigh);

export type EstimateNumbers = z.infer<typeof estimateSchema>;

export type Breakdown = {
  numbers: EstimateNumbers;
  ownerNotes: string; // in the owner's language
  customerNotes: string; // in the customer's language
};

export type EstimateRow = { type: QuoteLine["line_type"]; low: number; high: number };

export function buildEstimate(numbers: EstimateNumbers) {
  const side = (materials: number, labourHours: number) =>
    buildQuote({
      materials: [{ description: "", quantity: 1, unitPrice: materials }],
      materialsHandlingPercent: numbers.materialsHandlingPercent,
      setupHours: numbers.setupHours,
      labourHours,
      hourlyRate: numbers.hourlyRate,
      ohpPercent: numbers.ohpPercent,
      ivaPercent: numbers.ivaPercent,
    });
  const low = side(numbers.materialsLow, numbers.labourLow);
  const high = side(numbers.materialsHigh, numbers.labourHigh);
  const rows: EstimateRow[] = low.lines.map((line, index) => ({
    type: line.line_type,
    low: line.cents / 100,
    high: high.lines[index].cents / 100,
  }));
  return { rows, low: low.totalCents / 100, high: high.totalCents / 100 };
}
