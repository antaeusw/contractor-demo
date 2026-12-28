"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import type { Language } from "@/lib/contractor";
import { buildEstimate, estimateSchema, type Breakdown, type EstimateNumbers } from "@/lib/estimate";
import { OwnerError, runForOwner } from "@/lib/owner-action";
import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerTexts } from "@/lib/owner-texts";
import { processEnquiry } from "@/lib/process-enquiry";
import { REQUEST_TEXTS } from "@/lib/request-texts";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { translate } from "@/lib/translate";

// The draft, only if it belongs to the signed-in owner and still waits.
async function findDraft(messageId: string) {
  const contractor = await getOwnerContractor();
  const t = ownerTexts(contractor.owner_language);
  const { data, error } = await supabaseAdmin()
    .from("messages")
    .select(
      "id, kind, original_text, owner_translation, enquiry_id, enquiries!inner(contractor_id, customers(language))",
    )
    .eq("id", z.uuid().parse(messageId))
    .eq("status", "draft")
    .eq("enquiries.contractor_id", contractor.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new OwnerError(t.errGone);
  const { customers } = data.enquiries as unknown as { customers: { language: Language } };
  return { contractor, t, draft: data, language: customers.language };
}

async function logOwner(contractorId: string, enquiryId: string, type: string, details = {}) {
  const { error } = await supabaseAdmin()
    .from("events")
    .insert({ contractor_id: contractorId, enquiry_id: enquiryId, actor: "owner", type, details });
  if (error) throw error;
}

// Sends a draft. The owner has read it, so it goes out in the contractor's name.
// text is null when the owner changed nothing.
export async function sendDraft(messageId: string, text: string | null, referral: string) {
  return runForOwner(async () => {
    const { contractor, t, draft, language } = await findDraft(messageId);
    const edited = text === null ? null : z.string().trim().max(4000).parse(text);
    if (edited === "") throw new OwnerError(t.errEmpty);
    const extra = draft.kind === "decline" ? z.string().trim().max(1000).parse(referral) : "";

    let values: Record<string, unknown> = {};
    if (edited !== null || extra) {
      // The unchanged part keeps the wording already checked.
      const parts = [edited, extra || null].filter((part) => part !== null);
      const results = await translate(parts, language);
      const forCustomer = results.map(({ translation }) => translation);
      if (edited === null) forCustomer.unshift(draft.original_text);
      const own = [edited ?? draft.owner_translation ?? draft.original_text, extra].filter(Boolean).join("\n\n");
      values = {
        original_text: own,
        original_language: edited !== null ? results[0].language : contractor.owner_language,
        customer_translation: forCustomer.join("\n\n"),
        owner_translation: own,
        owner_translation_language: contractor.owner_language,
      };
    }
    const db = supabaseAdmin();
    const sent = await db
      .from("messages")
      .update({ ...values, sender: "owner", status: "sent", created_at: new Date().toISOString() })
      .eq("id", draft.id)
      .eq("status", "draft")
      .select("id");
    if (sent.error) throw sent.error;
    if (!sent.data.length) throw new OwnerError(t.errGone);

    if (draft.kind === "decline") {
      const { error } = await db.from("enquiries").update({ status: "declined" }).eq("id", draft.enquiry_id);
      if (error) throw error;
    }
    await logOwner(contractor.id, draft.enquiry_id, draft.kind === "decline" ? "declined" : "questions_sent", {
      edited: edited !== null,
      referral: Boolean(extra),
    });
    revalidatePath("/owner", "layout");
    return null;
  });
}

// Questions: sort the request without asking. Decline: keep the job.
export async function discardDraft(messageId: string) {
  return runForOwner(async () => {
    const { contractor, t, draft } = await findDraft(messageId);
    const db = supabaseAdmin();
    const done = await db
      .from("messages")
      .update({ status: "discarded" })
      .eq("id", draft.id)
      .eq("status", "draft")
      .select("id");
    if (done.error) throw done.error;
    if (!done.data.length) throw new OwnerError(t.errGone);

    const { error } = await db
      .from("enquiries")
      .update(
        draft.kind === "decline"
          ? { status: "estimating", triage: "needs_visit" }
          : { processing: "pending", assess_needed: true },
      )
      .eq("id", draft.enquiry_id);
    if (error) throw error;
    await logOwner(contractor.id, draft.enquiry_id, `${draft.kind}_discarded`);
    if (draft.kind === "question") after(() => processEnquiry(draft.enquiry_id));
    revalidatePath("/owner", "layout");
    return null;
  });
}

async function findEstimate(estimateId: string) {
  const contractor = await getOwnerContractor();
  const t = ownerTexts(contractor.owner_language);
  const { data, error } = await supabaseAdmin()
    .from("estimates")
    .select("id, enquiry_id, breakdown, enquiries!inner(contractor_id, customers(language))")
    .eq("id", z.uuid().parse(estimateId))
    .eq("status", "awaiting_owner")
    .eq("enquiries.contractor_id", contractor.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new OwnerError(t.errGone);
  const { customers } = data.enquiries as unknown as { customers: { language: Language } };
  return { contractor, t, estimate: data, before: data.breakdown as Breakdown, language: customers.language };
}

// numbers and notes hold what the owner sees on the screen, changed or not.
export async function approveEstimate(estimateId: string, numbers: EstimateNumbers, notes: string) {
  return runForOwner(async () => {
    const { contractor, t, estimate, before, language } = await findEstimate(estimateId);
    const parsed = estimateSchema.safeParse(numbers);
    if (!parsed.success) throw new OwnerError(t.errNumbers);
    const ownerNotes = z.string().trim().max(4000).parse(notes);
    const customerNotes =
      ownerNotes === before.ownerNotes
        ? before.customerNotes
        : ownerNotes && (await translate([ownerNotes], language))[0].translation;
    const breakdown: Breakdown = { numbers: parsed.data, ownerNotes, customerNotes };
    const { low, high } = buildEstimate(parsed.data);

    const db = supabaseAdmin();
    const sent = await db
      .from("estimates")
      .update({ breakdown, low, high, status: "sent", owner_approved_at: new Date().toISOString() })
      .eq("id", estimate.id)
      .eq("status", "awaiting_owner")
      .select("id");
    if (sent.error) throw sent.error;
    if (!sent.data.length) throw new OwnerError(t.errGone);
    // A visit may already be booked: keep that status.
    const { error } = await db
      .from("enquiries")
      .update({ status: "estimate_sent" })
      .eq("id", estimate.enquiry_id)
      .eq("status", "estimating");
    if (error) throw error;
    await logOwner(contractor.id, estimate.enquiry_id, "estimate_approved", { low, high });
    revalidatePath("/owner", "layout");
    return null;
  });
}

// Declines the job, with a polite message and the owner's referral if there is one.
export async function rejectEstimate(estimateId: string, referral: string) {
  return runForOwner(async () => {
    const { contractor, t, estimate, language } = await findEstimate(estimateId);
    const extra = z.string().trim().max(1000).parse(referral);
    const text = (code: Language) => REQUEST_TEXTS[code].declineText.replaceAll("{name}", () => contractor.name);
    const own = [text(contractor.owner_language as Language), extra].filter(Boolean).join("\n\n");
    const forCustomer = [text(language), extra && (await translate([extra], language))[0].translation];

    const db = supabaseAdmin();
    const done = await db
      .from("estimates")
      .update({ status: "rejected" })
      .eq("id", estimate.id)
      .eq("status", "awaiting_owner")
      .select("id");
    if (done.error) throw done.error;
    if (!done.data.length) throw new OwnerError(t.errGone);
    const message = await db.from("messages").insert({
      enquiry_id: estimate.enquiry_id,
      sender: "owner",
      kind: "decline",
      original_text: own,
      original_language: contractor.owner_language,
      customer_translation: forCustomer.filter(Boolean).join("\n\n"),
      owner_translation: own,
      owner_translation_language: contractor.owner_language,
    });
    if (message.error) throw message.error;
    const { error } = await db.from("enquiries").update({ status: "declined" }).eq("id", estimate.enquiry_id);
    if (error) throw error;
    await logOwner(contractor.id, estimate.enquiry_id, "declined", { referral: Boolean(extra) });
    revalidatePath("/owner", "layout");
    return null;
  });
}

export async function setContactMode(customerId: string, mode: string) {
  return runForOwner(async () => {
    const { error } = await supabaseAdmin()
      .from("customers")
      .update({ contact_mode: z.enum(["owner_only", "ai_assists"]).parse(mode) })
      .eq("id", z.uuid().parse(customerId))
      .eq("contractor_id", (await getOwnerContractor()).id);
    if (error) throw error;
    revalidatePath("/owner", "layout");
    return null;
  });
}
