import "server-only";
import { assessEnquiry } from "./assess-enquiry";
import type { Language } from "./contractor";
import { draftEstimate } from "./draft-estimate";
import { supabaseAdmin } from "./supabase-admin";
import { transcribe } from "./transcribe";
import { translate } from "./translate";

const STUCK_MINUTES = 6; // longer than the server lets one run last

// Reads a new request: voice notes and videos to text, then everything into
// the owner's language, then the follow-up questions or sorting.
// Safe to run again: it only does what is still missing.
export async function processEnquiry(enquiryId: string) {
  const db = supabaseAdmin();

  // Only one run at a time, unless the last one was cut off.
  const stuck = new Date(Date.now() - STUCK_MINUTES * 60_000).toISOString();
  const { data: enquiry, error } = await db
    .from("enquiries")
    .update({ processing: "working", processing_started_at: new Date().toISOString() })
    .eq("id", enquiryId)
    .or(`processing.in.(pending,failed),and(processing.eq.working,processing_started_at.lt.${stuck})`)
    .select("id, contractor_id, media_paths, processing_started_at, customers(language), contractors(owner_language)")
    .maybeSingle();
  if (error) throw error;
  if (!enquiry) return;

  let ok = true;
  try {
    const { language } = enquiry.customers as unknown as { language: string };
    ok = await transcribeFiles(enquiry.id, enquiry.contractor_id, enquiry.media_paths, language);
    const owner = enquiry.contractors as unknown as { owner_language: Language };
    await translateMessages(enquiry.id, owner.owner_language);
    if (ok) {
      await assessEnquiry(enquiry.id, enquiry.processing_started_at);
      await draftEstimate(enquiry.id);
    }
  } catch (problem) {
    console.error("Could not read the request:", problem);
    ok = false;
  }
  const saved = await db
    .from("enquiries")
    .update({ processing: ok ? "done" : "failed" })
    .eq("id", enquiry.id)
    .eq("processing", "working")
    .eq("processing_started_at", enquiry.processing_started_at); // a reply may have started a newer run
  if (saved.error) throw saved.error;
}

// After the owner changes language: translate the newest requests again. Older
// ones keep the "translate" button in the inbox.
export async function translateAgain(contractorId: string) {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("enquiries")
    .update({ processing: "pending" })
    .eq("contractor_id", contractorId)
    .eq("processing", "done")
    .select("id, created_at");
  if (error) throw error;
  const newest = data.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 30);
  for (let start = 0; start < newest.length; start += 5) {
    await Promise.allSettled(newest.slice(start, start + 5).map(({ id }) => processEnquiry(id)));
  }
}

// False if a file could not be read. The others are still saved.
async function transcribeFiles(enquiryId: string, contractorId: string, paths: string[], language: string) {
  const db = supabaseAdmin();
  const [done, services] = await Promise.all([
    db.from("messages").select("media_path").eq("enquiry_id", enquiryId).not("media_path", "is", null),
    db.from("service_templates").select("name, trade").eq("contractor_id", contractorId),
  ]);
  if (done.error) throw done.error;
  if (services.error) throw services.error;

  // The contractor's own trade words, in Spanish and the customer's language.
  const terms = [
    ...new Set(
      services.data.flatMap(({ name, trade }) => [trade, name.es, name[language]]).filter(Boolean) as string[],
    ),
  ].slice(0, 100);

  const waiting = paths.filter(
    (path) => /\/(voice|video)-[^/]+$/.test(path) && !done.data.some(({ media_path }) => media_path === path),
  );
  const results = await Promise.allSettled(
    waiting.map(async (path) => {
      const file = await db.storage.from("enquiry-media").download(path);
      if (file.error) throw file.error;
      const text = await transcribe(file.data, path.split(".").pop()!, terms);
      if (!text) return; // a silent video, for example
      const { error } = await db.from("messages").insert({
        enquiry_id: enquiryId,
        sender: "customer",
        source: path.includes("/voice-") ? "voice" : "video",
        media_path: path,
        original_text: text,
        original_language: language, // translateMessages checks the real one
      });
      if (error && error.code !== "23505") throw error;
    }),
  );
  for (const result of results) {
    if (result.status === "rejected") console.error("Could not transcribe a file:", result.reason);
  }
  return results.every(({ status }) => status === "fulfilled");
}

async function translateMessages(enquiryId: string, target: Language) {
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("messages")
    .select("id, original_text")
    .eq("enquiry_id", enquiryId)
    .neq("original_text", "") // a reply with only photos
    .or(`owner_translation_language.is.null,owner_translation_language.neq.${target}`)
    .order("created_at");
  if (error) throw error;

  const results = await translate(data.map(({ original_text }) => original_text), target);
  for (const [index, { id }] of data.entries()) {
    const { language, translation } = results[index];
    const saved = await db
      .from("messages")
      .update({
        original_language: language,
        owner_translation: translation,
        owner_translation_language: target,
      })
      .eq("id", id);
    if (saved.error) throw saved.error;
  }
}
