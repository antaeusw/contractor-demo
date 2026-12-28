import { z } from "zod";
import { buildQuote } from "./quote";

// A quote as the owner edits it. Used by the editor and checked again on the server.
const amount = z.number().min(0).max(1_000_000);
const hours = z.number().min(0).max(10_000);
const percent = z.number().min(0).max(100);
const list = z.array(z.string().trim().min(1).max(500)).max(40);

export const quoteSchema = z.object({
  materials: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(300),
        quantity: amount,
        unit: z.string().trim().max(20),
        unitPrice: amount.nullable(), // null: the owner still has to fill it in
        priceDate: z.iso.date().nullable(),
      }),
    )
    .max(60),
  materialsHandlingPercent: percent,
  setupHours: hours,
  labourHours: hours,
  hourlyRate: amount,
  ohpPercent: percent,
  ivaPercent: z.union([z.literal(21), z.literal(10)]),
  inclusions: list,
  exclusions: list,
  risks: list,
  validUntil: z.iso.date(),
  depositPercent: percent,
  depositTerms: z.string().trim().max(1000),
  remarks: z.string().max(2000), // from the AI, for the owner only
});
export type QuoteContent = z.infer<typeof quoteSchema>;

export const missingPrice = (content: QuoteContent) => content.materials.some(({ unitPrice }) => unitPrice === null);

export const quoteTotals = (content: QuoteContent) =>
  buildQuote({
    ...content,
    materials: content.materials.map((item) => ({
      ...item,
      unitPrice: item.unitPrice ?? 0,
      priceDate: item.priceDate ?? undefined,
    })),
  });

// Today in Spain, plus a number of days, as YYYY-MM-DD.
export const spanishDate = (days = 0) =>
  new Date(Date.now() + days * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

// The AI lists the work; the adding up happens here, because it makes mistakes with sums.
export const workSchema = z
  .array(
    z.object({
      task: z.string().describe("A few words, in the owner's language"),
      units: z.number().describe("How many, or 1 for a job counted as a whole"),
      hours_per_unit: z.number(),
    }),
  )
  .describe("The labour, one line per kind of work. Never a total");

export function addHours(work: z.infer<typeof workSchema>, language: string) {
  const show = (value: number) => value.toLocaleString(language, { maximumFractionDigits: 2 });
  const parts = work.map(({ task, units, hours_per_unit }) => ({ task, hours: units * hours_per_unit }));
  return {
    hours: Number(parts.reduce((total, { hours }) => total + hours, 0).toFixed(2)),
    explained: parts.map(({ task, hours }) => `${task}: ${show(hours)} h`).join(" + "),
  };
}
