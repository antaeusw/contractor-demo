import type { QuoteContent } from "./quote-content";
import { quoteTotals } from "./quote-content";
import { sameText } from "./prices";

export type Change = { label: string; before: string | null; after: string | null };
type Labels = Record<
  | "setupHours" | "labourHours" | "hourlyRate" | "handlingPercent" | "ohpPercent" | "depositPercent"
  | "depositTerms" | "inclusions" | "exclusions" | "risks" | "validUntil" | "total",
  string
>;

// What is different between the quote the customer has and the new version.
export function quoteChanges(
  before: QuoteContent,
  after: QuoteContent,
  t: Labels,
  money: (value: number) => string,
): Change[] {
  const changes: Change[] = [];
  const add = (label: string, old: string | null, now: string | null) => {
    if (old !== now) changes.push({ label, before: old, after: now });
  };
  const show = (item: QuoteContent["materials"][number]) =>
    `${item.quantity} ${item.unit} × ${item.unitPrice === null ? "?" : money(item.unitPrice)}`;

  const left = [...before.materials];
  for (const item of after.materials) {
    const index = left.findIndex(({ description }) => sameText(description, item.description));
    const [old] = index < 0 ? [] : left.splice(index, 1);
    add(item.description, old ? show(old) : null, show(item));
  }
  for (const old of left) add(old.description, show(old), null);

  const numbers = [
    ["setupHours", t.setupHours],
    ["labourHours", t.labourHours],
    ["hourlyRate", t.hourlyRate],
    ["materialsHandlingPercent", t.handlingPercent],
    ["ohpPercent", t.ohpPercent],
    ["ivaPercent", "IVA (%)"],
    ["depositPercent", t.depositPercent],
    ["validUntil", t.validUntil],
  ] as const;
  for (const [key, label] of numbers) add(label, String(before[key]), String(after[key]));
  add(t.depositTerms, before.depositTerms || null, after.depositTerms || null);
  for (const key of ["inclusions", "exclusions", "risks"] as const) {
    for (const text of before[key]) if (!after[key].includes(text)) add(t[key], text, null);
    for (const text of after[key]) if (!before[key].includes(text)) add(t[key], null, text);
  }
  add(t.total, money(quoteTotals(before).totalCents / 100), money(quoteTotals(after).totalCents / 100));
  return changes;
}
