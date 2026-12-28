"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { changeQuote } from "@/lib/change-quote";
import type { Language } from "@/lib/contractor";
import { draftQuote, startEmptyQuote } from "@/lib/draft-quote";
import { readJobResult } from "@/lib/job-result";
import { mediaType } from "@/lib/enquiry";
import { OwnerError, runForOwner } from "@/lib/owner-action";
import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerTexts } from "@/lib/owner-texts";
import { loadPriceBook } from "@/lib/price-book";
import { missingPrice, quoteSchema, spanishDate, type QuoteContent } from "@/lib/quote-content";
import { sendQuote } from "@/lib/send-quote";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { transcribe } from "@/lib/transcribe";

const BUCKET = "enquiry-media";

async function findJob(enquiryId: string) {
  const contractor = await getOwnerContractor();
  const t = ownerTexts(contractor.owner_language);
  const { data, error } = await supabaseAdmin()
    .from("enquiries")
    .select("id")
    .eq("id", z.uuid().parse(enquiryId))
    .eq("contractor_id", contractor.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new OwnerError(t.errGone);
  return { contractor, t, id: data.id as string, folder: `${contractor.id}/${data.id}` };
}

const filesSchema = z
  .array(z.object({ kind: z.enum(["photo", "voice"]), extension: z.string().max(10) }))
  .max(11);

export async function startNote(enquiryId: string, input: z.input<typeof filesSchema>) {
  return runForOwner(async () => {
    const { folder } = await findJob(enquiryId);
    return Promise.all(
      filesSchema.parse(input).map(async ({ kind, extension }) => {
        const contentType = mediaType(kind, extension);
        if (!contentType) throw new Error("Invalid file type");
        const { data, error } = await supabaseAdmin()
          .storage.from(BUCKET)
          .createSignedUploadUrl(`${folder}/${kind}-${randomUUID()}.${extension}`);
        if (error) throw error;
        return { path: data.path, token: data.token, contentType };
      }),
    );
  });
}

// Saves what the owner wrote and said. The voice note is written out first.
export async function saveNote(enquiryId: string, kind: string, input: string, mediaPaths: string[]) {
  return runForOwner(async () => {
    const { contractor, t, id, folder } = await findJob(enquiryId);
    const typed = z.string().trim().max(4000).parse(input);
    const paths = z.array(z.string().max(200)).max(11).parse(mediaPaths);
    if (paths.some((path) => !path.startsWith(`${folder}/`) || !/\/(photo|voice)-[0-9a-f-]{36}\.[a-z0-9]+$/.test(path))) {
      throw new Error("Invalid file path");
    }
    const spoken = await Promise.all(
      paths
        .filter((path) => path.includes("/voice-"))
        .map(async (path) => {
          const { data, error } = await supabaseAdmin().storage.from(BUCKET).download(path);
          if (error) throw error;
          const terms = (await loadPriceBook(contractor.id)).map(({ name }) => name).slice(0, 100);
          return transcribe(data, path.split(".").pop()!, terms);
        }),
    );
    const body = [typed, ...spoken].filter(Boolean).join("\n\n");
    if (!body) throw new OwnerError(t.errEmpty);
    const { error } = await supabaseAdmin()
      .from("notes")
      .insert({ enquiry_id: id, kind: z.enum(["visit", "call", "done"]).parse(kind), body, media_paths: paths });
    if (error) throw error;
    revalidatePath("/owner", "layout");
    return null;
  });
}

export async function draftFromNotes(enquiryId: string) {
  return runForOwner(async () => {
    const { contractor, t, id } = await findJob(enquiryId);
    if (!(await draftQuote(contractor.id, id))) throw new OwnerError(t.errGone);
    revalidatePath("/owner", "layout");
    return null;
  });
}

// After the job: the AI reads the hours and extra materials from the note.
export async function readResult(enquiryId: string) {
  return runForOwner(async () => {
    const { contractor, t, id } = await findJob(enquiryId);
    if (!(await readJobResult(contractor.id, id))) throw new OwnerError(t.errGone);
    revalidatePath("/owner", "layout");
    return null;
  });
}

export async function confirmResult(enquiryId: string, hours: number, materials: string[]) {
  return runForOwner(async () => {
    const { contractor, t, id } = await findJob(enquiryId);
    const values = {
      actual_hours: z.number().min(0).max(10_000).parse(hours),
      extra_materials: z.array(z.string().trim().max(300)).max(60).parse(materials).filter(Boolean),
    };
    const db = supabaseAdmin();
    const { data, error } = await db
      .from("job_results")
      .update({ ...values, confirmed_at: new Date().toISOString() })
      .eq("enquiry_id", id)
      .is("confirmed_at", null)
      .select("quoted_hours");
    if (error) throw error;
    if (!data.length) throw new OwnerError(t.errGone);
    const logged = await db.from("events").insert({
      contractor_id: contractor.id,
      enquiry_id: id,
      actor: "owner",
      type: "job_finished",
      details: { quoted_hours: data[0].quoted_hours, ...values },
    });
    if (logged.error) throw logged.error;
    revalidatePath("/owner", "layout");
    return null;
  });
}

// After a call: a new version of the quote the customer already has.
export async function changeFromNotes(enquiryId: string) {
  return runForOwner(async () => {
    const { contractor, t, id } = await findJob(enquiryId);
    if (!(await changeQuote(contractor.id, id))) throw new OwnerError(t.errGone);
    revalidatePath("/owner", "layout");
    return null;
  });
}

export async function startEmpty(enquiryId: string) {
  return runForOwner(async () => {
    const { contractor, t, id } = await findJob(enquiryId);
    if (!(await startEmptyQuote(contractor.id, id))) throw new OwnerError(t.errGone);
    revalidatePath("/owner", "layout");
    return null;
  });
}

async function findQuote(quoteId: string, input: QuoteContent) {
  const contractor = await getOwnerContractor();
  const t = ownerTexts(contractor.owner_language);
  const parsed = quoteSchema.safeParse(input);
  if (!parsed.success) throw new OwnerError(t.errQuote);
  const { data, error } = await supabaseAdmin()
    .from("quotes")
    .select("id, enquiries!inner(contractor_id, customers(language))")
    .eq("id", z.uuid().parse(quoteId))
    .eq("status", "draft")
    .eq("enquiries.contractor_id", contractor.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new OwnerError(t.errGone);
  const { customers } = data.enquiries as unknown as { customers: { language: Language } };
  return { contractor, t, id: data.id as string, content: parsed.data, language: customers.language };
}

export async function saveQuote(quoteId: string, input: QuoteContent) {
  return runForOwner(async () => {
    const { id, content } = await findQuote(quoteId, input);
    const { error } = await supabaseAdmin().from("quotes").update({ content }).eq("id", id).eq("status", "draft");
    if (error) throw error;
    revalidatePath("/owner", "layout");
    return null;
  });
}

export async function approveQuote(quoteId: string, input: QuoteContent) {
  return runForOwner(async () => {
    const { contractor, t, id, content, language } = await findQuote(quoteId, input);
    if (missingPrice(content)) throw new OwnerError(t.errPrice);
    if (content.validUntil < spanishDate()) throw new OwnerError(t.errValid);
    if (!(await sendQuote(contractor.id, id, content, language))) throw new OwnerError(t.errGone);
    revalidatePath("/owner", "layout");
    return null;
  });
}
