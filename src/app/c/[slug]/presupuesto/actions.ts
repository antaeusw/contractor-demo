"use server";

import { z } from "zod";
import { loadCustomerQuote } from "@/lib/customer-quote";
import type { ErrorText } from "@/lib/request-texts";
import { supabaseAdmin } from "@/lib/supabase-admin";

type Result = { ok: true } | { ok: false; error: ErrorText };

// Anyone can call these actions, so they check the quote's key again.
async function run(work: () => Promise<ErrorText | null>): Promise<Result> {
  try {
    const error = await work();
    return error ? { ok: false, error } : { ok: true };
  } catch (error) {
    console.error("Quote action failed:", error);
    return { ok: false, error: "errGeneral" };
  }
}

// A property manager adds their own fee before passing the quote to their client.
export async function setMarkup(slug: string, key: string, percent: number, secondApprover: string) {
  return run(async () => {
    const quote = await loadCustomerQuote(slug, key);
    if (!quote?.isManager || !quote.canAccept) return "errQuoteClosed";
    const value = z.number().min(0).max(100).safeParse(percent);
    if (!value.success) return "errMarkup";
    const db = supabaseAdmin();
    const { data, error } = await db
      .from("quotes")
      .update({ markup_percent: value.data })
      .eq("id", quote.id)
      .eq("status", "sent")
      .select("enquiries(customer_id)");
    if (error) throw error;
    if (!data.length) return "errQuoteClosed";
    const { customer_id } = data[0].enquiries as unknown as { customer_id: string };
    const saved = await db
      .from("customers")
      .update({ second_approver_name: z.string().trim().max(200).parse(secondApprover) || null })
      .eq("id", customer_id);
    if (saved.error) throw saved.error;
    return null;
  });
}
