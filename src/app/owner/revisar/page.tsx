import type { Metadata } from "next";
import Link from "next/link";
import type { Breakdown } from "@/lib/estimate";
import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerTexts } from "@/lib/owner-texts";
import { spanishDate } from "@/lib/quote-content";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { LoseQuote } from "../lose-quote";
import { OfferVisit } from "../offer-visit";
import { DraftCard } from "./draft-card";
import { EstimateCard } from "./estimate-card";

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
  const estimates = await supabaseAdmin()
    .from("estimates")
    .select("id, breakdown, enquiries!inner(contractor_id, triage_reason, customers(name))")
    .eq("status", "awaiting_owner")
    .eq("enquiries.contractor_id", contractor.id)
    .order("created_at");
  if (estimates.error) throw estimates.error;
  // Customers who want a visit, or need one before any price, and have no times yet.
  const visits = await supabaseAdmin()
    .from("enquiries")
    .select("id, triage_reason, visit_wish, customers(name), visits(id)")
    .eq("contractor_id", contractor.id)
    .neq("visits.status", "replaced")
    .or("and(status.eq.estimate_sent,visit_wish.not.is.null),and(status.eq.estimating,triage.eq.needs_visit)")
    .order("created_at");
  if (visits.error) throw visits.error;
  const waiting = visits.data.filter((enquiry) => enquiry.visits.length === 0);
  // Quotes that ran out: ask why, or send a new version.
  const expired = await supabaseAdmin()
    .from("quotes")
    .select("id, enquiry_id, enquiries!inner(contractor_id, status, customers(name))")
    .eq("status", "sent")
    .lt("valid_until", spanishDate())
    .eq("enquiries.contractor_id", contractor.id)
    .eq("enquiries.status", "quote_sent")
    .order("valid_until");
  if (expired.error) throw expired.error;
  const count = data.length + estimates.data.length + waiting.length + expired.data.length;

  return (
    <main lang={contractor.owner_language} className="mx-auto w-full max-w-2xl p-5 pb-16">
      <h1 className="mb-2 text-2xl font-bold">
        {t.review} ({count})
      </h1>
      <p className="mb-5 text-neutral-600">{count ? t.reviewIntro : t.nothing}</p>
      <ul className="flex flex-col gap-4">
        {estimates.data.map((estimate) => {
          const enquiry = estimate.enquiries as unknown as { triage_reason: string | null; customers: { name: string } };
          return (
            <li key={estimate.id} className="rounded-xl border border-neutral-300 p-4">
              <h2 className="text-lg font-semibold break-words">{enquiry.customers.name}</h2>
              <p className="mb-3 font-medium">{t.estimateDraft}</p>
              {enquiry.triage_reason && (
                <p className="mb-3 rounded-lg bg-neutral-100 px-4 py-3">{enquiry.triage_reason}</p>
              )}
              <EstimateCard
                t={t}
                language={contractor.owner_language}
                id={estimate.id}
                breakdown={estimate.breakdown as Breakdown}
              />
            </li>
          );
        })}
        {expired.data.map((quote) => (
          <li key={quote.id} className="rounded-xl border border-neutral-300 p-4">
            <h2 className="text-lg font-semibold break-words">
              {(quote.enquiries as unknown as { customers: { name: string } }).customers.name}
            </h2>
            <p className="mb-3">{t.quoteRanOut}</p>
            <LoseQuote t={t} quoteId={quote.id} open />
            <Link href={`/owner/presupuesto/${quote.enquiry_id}`} prefetch={false} className="block py-3 underline">
              {t.editAgain}
            </Link>
          </li>
        ))}
        {waiting.map((enquiry) => (
          <li key={enquiry.id} className="rounded-xl border border-neutral-300 p-4">
            <h2 className="text-lg font-semibold break-words">
              {(enquiry.customers as unknown as { name: string }).name}
            </h2>
            <p className="mb-3 font-medium">{t.visitTitle}</p>
            {enquiry.triage_reason && (
              <p className="mb-3 rounded-lg bg-neutral-100 px-4 py-3">{enquiry.triage_reason}</p>
            )}
            <OfferVisit
              t={t}
              language={contractor.owner_language}
              enquiryId={enquiry.id}
              wish={enquiry.visit_wish}
              visit={null}
            />
          </li>
        ))}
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
