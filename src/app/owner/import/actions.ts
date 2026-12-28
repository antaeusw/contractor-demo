"use server";

import { z } from "zod";
import {
  proposalSchema,
  type Draft,
  type Proposal,
  type QuoteFile,
  type Suggestion,
} from "@/lib/import-proposals";
import {
  checkPath,
  createUpload,
  downloadFile,
  logEvents,
  OwnerError,
  runForOwner,
} from "@/lib/owner-action";
import { loadPriceBook, type PriceBookItem } from "@/lib/price-book";
import { sameText as same } from "@/lib/prices";
import { readQuote, type QuoteData } from "@/lib/read-quote";
import { fillText, ownerTexts } from "@/lib/owner-texts";
import { getOwnerContractor } from "@/lib/owner-auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

const BUCKET = "past-quotes";
type OwnerContractor = Awaited<ReturnType<typeof getOwnerContractor>>;

// Step 1: a one-time link so the browser sends the file straight to the private bucket.
export async function startUpload(extension: string) {
  return runForOwner(async () => {
    const type = z.enum(["pdf", "jpg", "csv", "xlsx"]).parse(extension);
    const contractor = await getOwnerContractor();
    return createUpload(BUCKET, contractor.id, type);
  });
}

// Step 2: Claude reads the file. Nothing is saved here, only suggested.
export async function readUploadedQuote(path: string) {
  return runForOwner(async () => {
    const contractor = await getOwnerContractor();
    const extension = checkPath(path, contractor.id);
    const bytes = await downloadFile(BUCKET, path);

    const [services, materials] = await Promise.all([
      loadServices(contractor.id),
      loadPriceBook(contractor.id),
    ]);
    const quote = await readQuote(bytes, extension, [
      ...services.map((item) => `${item.name.es} (${item.unit})`),
      ...materials.map((item) => `${item.name} (${item.unit})`),
    ], contractor.owner_language);
    if (!quote.is_quote) throw new OwnerError("errNotQuote");

    return {
      quoteDate: validDate(quote.quote_date),
      suggestions: toSuggestions(quote, contractor, services, materials),
    };
  });
}

// Step 3: the owner's click. This is the only place that saves anything.
export async function decide(
  decision: "accept" | "ignore",
  draft: Draft,
  file: QuoteFile,
  edited: boolean,
) {
  return runForOwner(async () => {
    const contractor = await getOwnerContractor();
    checkPath(file.path, contractor.id);
    const accept = z.enum(["accept", "ignore"]).parse(decision) === "accept";

    let details: Draft = draft;
    if (accept) {
      const parsed = proposalSchema.safeParse(draft);
      if (!parsed.success) throw new OwnerError("errData");
      details = parsed.data;
      await save(parsed.data, contractor, file);
    } else if (JSON.stringify(draft).length > 20_000) {
      throw new Error("Proposal too large");
    }

    await logEvents(contractor.id, [
      {
        type: accept ? "import_accepted" : "import_ignored",
        details: { proposal: details, edited: accept && edited === true, source_file: file.path },
      },
    ]);
    return null;
  });
}

async function loadServices(contractorId: string) {
  const { data, error } = await supabaseAdmin()
    .from("service_templates")
    .select("id, name, unit, setup_cleanup_hours, labour_hours_per_unit")
    .eq("contractor_id", contractorId);
  if (error) throw error;
  return data;
}

async function save(proposal: Proposal, contractor: OwnerContractor, file: QuoteFile) {
  const db = supabaseAdmin();
  const imported_at = new Date().toISOString();
  const mark = { source: "imported_quote", imported_at, source_file: file.path };

  // Same name and unit: update it instead of adding a duplicate.
  if (proposal.kind === "service") {
    const { name, trade, unit, setup_cleanup_hours, labour_hours_per_unit } = proposal;
    const values = { trade, unit, setup_cleanup_hours, labour_hours_per_unit };
    const existing = (await loadServices(contractor.id)).find(
      (item) => same(item.name.es, name.es) && same(item.unit, proposal.unit),
    );
    const { error } = existing
      ? await db.from("service_templates").update({ ...values, ...mark }).eq("id", existing.id)
      : await db
          .from("service_templates")
          .insert({ contractor_id: contractor.id, name, ...values, ...mark });
    if (error) throw error;
    return;
  }

  if (proposal.kind === "material") {
    const values = {
      unit_price: proposal.unit_price,
      list_price: null, // a past quote only shows the price paid
      discount_percent: null,
      price_date: validDate(file.quoteDate) ?? imported_at.slice(0, 10),
      ...mark,
    };
    const existing = (await loadPriceBook(contractor.id)).find(
      (item) => same(item.name, proposal.name) && same(item.unit, proposal.unit),
    );
    const { error } = existing
      ? await db.from("price_book_items").update(values).eq("id", existing.id)
      : await db.from("price_book_items").insert({
          contractor_id: contractor.id,
          name: proposal.name,
          unit: proposal.unit,
          ...values,
        });
    if (error) throw error;
    return;
  }

  // Settings. New inclusions and exclusions are added to the ones already saved.
  const value =
    "items" in proposal
      ? [...new Set([...contractor[proposal.kind], ...proposal.items])]
      : proposal.value;
  const { error } = await db
    .from("contractors")
    .update({
      [proposal.kind]: value,
      setting_sources: { ...contractor.setting_sources, [proposal.kind]: mark },
    })
    .eq("id", contractor.id);
  if (error) throw error;
}

function validDate(date: string | null) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  const real = !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(date);
  return real && parsed.getTime() <= Date.now() ? date : null;
}

const round = (value: number, decimals: number) => Number(value.toFixed(decimals));
const show = (value: number) => value.toLocaleString("es-ES", { maximumFractionDigits: 4 });

function toSuggestions(
  quote: QuoteData,
  contractor: OwnerContractor,
  services: Awaited<ReturnType<typeof loadServices>>,
  materials: PriceBookItem[],
): Suggestion[] {
  const suggestions: Suggestion[] = [];

  const settings = [
    ["hourly_rate", quote.hourly_rate, " €/h"],
    ["ohp_percent", quote.ohp_percent, " %"],
    ["materials_handling_percent", quote.materials_handling_percent, " %"],
    ["default_iva_percent", quote.iva_percent, " %"],
  ] as const;
  for (const [kind, { value, reason }, unit] of settings) {
    if (value === null) continue;
    const parsed = proposalSchema.safeParse({ kind, value: round(value, 2) });
    if (!parsed.success) continue; // for example an IVA rate we do not use
    const saved = contractor[kind];
    suggestions.push({
      draft: parsed.data as Draft,
      reason,
      current: saved === null ? null : show(saved) + unit,
    });
  }

  for (const { reason, ...service } of quote.services) {
    const existing = services.find(
      (item) => same(item.name.es, service.name.es) && same(item.unit, service.unit),
    );
    const { setup_cleanup_hours: setup, labour_hours_per_unit: labour } = service;
    suggestions.push({
      draft: {
        kind: "service",
        ...service,
        setup_cleanup_hours: setup === null ? null : round(setup, 4),
        labour_hours_per_unit: labour === null ? null : round(labour, 4),
      },
      reason,
      current: existing
        ? fillText(ownerTexts(contractor.owner_language).currentService, {
            setup: show(existing.setup_cleanup_hours),
            labour: show(existing.labour_hours_per_unit),
            unit: existing.unit,
          })
        : null,
    });
  }

  for (const { reason, ...material } of quote.materials) {
    const existing = materials.find(
      (item) => same(item.name, material.name) && same(item.unit, material.unit),
    );
    suggestions.push({
      draft: { kind: "material", ...material, unit_price: round(material.unit_price, 2) },
      reason,
      current: existing ? `${show(existing.unit_price)} €` : null,
    });
  }

  for (const [kind, items] of [
    ["typical_inclusions", quote.inclusions],
    ["typical_exclusions", quote.exclusions],
  ] as const) {
    const fresh = items.filter((item) => !contractor[kind].some((old: string) => same(old, item)));
    if (fresh.length) suggestions.push({ draft: { kind, items: fresh }, reason: "", current: null });
  }
  return suggestions;
}
