import { z } from "zod";

// What the owner can accept, edit or ignore. Used by the review screen and
// checked again on the server before anything is saved.

const text = z.string().trim().min(1).max(200);
const hours = z.number().min(0).max(1000);
const percent = z.number().min(0).max(100);

export const serviceNames = z.object({
  es: text,
  en: text,
  de: text,
  sv: text,
  fi: text,
  fr: text,
});

export const proposalSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("service"),
    name: serviceNames,
    trade: text,
    unit: text,
    setup_cleanup_hours: hours,
    labour_hours_per_unit: hours,
  }),
  z.object({
    kind: z.literal("material"),
    name: text,
    unit: text,
    unit_price: z.number().min(0).max(1_000_000),
  }),
  z.object({
    kind: z.literal("hourly_rate"),
    value: z.number().min(0).max(10_000),
  }),
  z.object({ kind: z.literal("ohp_percent"), value: percent }),
  z.object({ kind: z.literal("materials_handling_percent"), value: percent }),
  z.object({
    kind: z.literal("default_iva_percent"),
    value: z.union([z.literal(21), z.literal(10)]),
  }),
  z.object({
    kind: z.enum(["typical_inclusions", "typical_exclusions"]),
    items: z.array(z.string().trim().min(1).max(300)).min(1).max(50),
  }),
]);

export type Proposal = z.infer<typeof proposalSchema>;

// Hours are empty when the quote does not say: the owner must fill them in.
type ServiceDraft = Omit<
  Extract<Proposal, { kind: "service" }>,
  "setup_cleanup_hours" | "labour_hours_per_unit"
> & { setup_cleanup_hours: number | null; labour_hours_per_unit: number | null };

export type Draft = Exclude<Proposal, { kind: "service" }> | ServiceDraft;

export type Suggestion = {
  draft: Draft;
  reason: string; // how it was worked out, in the owner's language
  current: string | null; // what is saved now, if accepting would replace it
};

export type QuoteFile = { path: string; quoteDate: string | null };
