import type { Metadata } from "next";
import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerTexts } from "@/lib/owner-texts";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { DraftCard } from "./draft-card";

export const metadata: Metadata = { title: "Revisar", robots: { index: false }, referrer: "no-referrer" };
export const instant = false;
// Sorting a request again runs after the owner discards the questions.
export const maxDuration = 300;

export default async function ReviewPage() {
  const contractor = await getOwnerContractor();
  const t = ownerTexts(contractor.owner_language);
  const { data, error } = await supabaseAdmin()
    .from("messages")
    .select(
      "id, kind, original_text, original_language, owner_translation, enquiries!inner(contractor_id, triage_reason, customers(name))",
    )
    .eq("status", "draft")
    .in("kind", ["question", "decline"])
    .eq("enquiries.contractor_id", contractor.id)
    .order("created_at");
  if (error) throw error;

  return (
    <main lang={contractor.owner_language} className="mx-auto w-full max-w-2xl p-5 pb-16">
      <h1 className="mb-2 text-2xl font-bold">
        {t.review} ({data.length})
      </h1>
      <p className="mb-5 text-neutral-600">{data.length ? t.reviewIntro : t.nothing}</p>
      <ul className="flex flex-col gap-4">
        {data.map((draft) => {
          const enquiry = draft.enquiries as unknown as { triage_reason: string | null; customers: { name: string } };
          return (
            <li key={draft.id} className="rounded-xl border border-neutral-300 p-4">
              <h2 className="text-lg font-semibold break-words">{enquiry.customers.name}</h2>
              <p className="mb-3 font-medium">{draft.kind === "decline" ? t.declineDraft : t.questionDraft}</p>
              {enquiry.triage_reason && (
                <p className="mb-3 rounded-lg bg-neutral-100 px-4 py-3">
                  {t.why}: {enquiry.triage_reason}
                </p>
              )}
              <DraftCard
                t={t}
                id={draft.id}
                kind={draft.kind}
                text={draft.owner_translation ?? draft.original_text}
                customerText={draft.original_text}
                customerLanguage={draft.original_language}
              />
            </li>
          );
        })}
      </ul>
    </main>
  );
}
