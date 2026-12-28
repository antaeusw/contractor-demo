import "server-only";
import type { Language } from "./contractor";
import { supabaseAdmin } from "./supabase-admin";
import { translate } from "./translate";

// Sends the owner's own words, in any language, in the customer's language.
// False if the request does not belong to this contractor.
export async function replyToCustomer(
  contractor: { id: string; owner_language: string },
  enquiryId: string,
  text: string,
) {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("enquiries")
    .select("id, customers(language)")
    .eq("id", enquiryId)
    .eq("contractor_id", contractor.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return false;
  const { language } = data.customers as unknown as { language: Language };
  const [result] = await translate([text], language);
  const saved = await db.from("messages").insert({
    enquiry_id: data.id,
    sender: "owner",
    original_text: text,
    original_language: result.language,
    customer_translation: result.translation,
    // The owner wrote it, so there is nothing to translate for them.
    owner_translation: text,
    owner_translation_language: contractor.owner_language,
  });
  if (saved.error) throw saved.error;
  const logged = await db.from("events").insert({
    contractor_id: contractor.id,
    enquiry_id: data.id,
    actor: "owner",
    type: "owner_replied",
    details: { language: result.language },
  });
  if (logged.error) throw logged.error;
  return true;
}
