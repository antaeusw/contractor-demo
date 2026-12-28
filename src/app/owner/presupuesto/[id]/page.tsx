import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import type { Language } from "@/lib/contractor";
import { money } from "@/lib/money-texts";
import { notifyLink } from "@/lib/notify-link";
import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerTexts, quoteStatusText } from "@/lib/owner-texts";
import { loadPriceBook } from "@/lib/price-book";
import type { QuoteContent } from "@/lib/quote-content";
import { REQUEST_TEXTS } from "@/lib/request-texts";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { LoseQuote } from "../../lose-quote";
import { JobDone, type JobResult } from "./job-done";
import { NoteForm } from "./note-form";
import { QuoteEditor } from "./quote-editor";
import { StartEmpty } from "./start-empty";

export const metadata: Metadata = { title: "Presupuesto", robots: { index: false }, referrer: "no-referrer" };
export const instant = false;
export const maxDuration = 300; // writing out a voice note and drafting take a while

export default async function QuotePage({ params }: PageProps<"/owner/presupuesto/[id]">) {
  const contractor = await getOwnerContractor();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { data: enquiry, error } = await supabaseAdmin()
    .from("enquiries")
    .select(
      "id, status, customers(name, phone, email, language), notes(id, kind, body, created_at), quotes(id, version, status, content, sent_at, accepted_by, quote_lines(amount)), job_results(quoted_hours, actual_hours, extra_materials, confirmed_at)",
    )
    .eq("id", id)
    .eq("contractor_id", contractor.id)
    .maybeSingle();
  if (error) throw error;
  if (!enquiry) notFound();

  const language = contractor.owner_language as Language;
  const t = ownerTexts(language);
  const draft = enquiry.quotes.find(({ status }) => status === "draft");
  const sent = enquiry.quotes.filter(({ status }) => status !== "draft").sort((a, b) => b.version - a.version);
  const notes = enquiry.notes
    .filter(({ kind }) => kind !== "done")
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const accepted = enquiry.quotes.find(({ status }) => status === "accepted");
  const result = enquiry.job_results as unknown as JobResult | null;
  const current = enquiry.quotes.find(({ status }) => status === "sent");
  const kind = current ? "call" : "visit";
  const customer = enquiry.customers as unknown as { name: string; phone: string | null; email: string | null; language: string };
  const notify = sent.length ? await notifyLink(contractor, customer, enquiry.id) : null;
  const open = !["accepted", "declined", "closed"].includes(enquiry.status);
  const book = draft && open ? await loadPriceBook(contractor.id) : [];

  return (
    <main lang={language} className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-5 pb-16">
      <div>
        <h1 className="text-2xl font-bold">{t.quote}</h1>
        <p className="text-lg break-words">{customer.name}</p>
      </div>

      {sent.length > 0 && (
        <ul className="flex flex-col gap-2">
          {sent.map((quote) => (
            <li key={quote.id} className="rounded-lg border border-neutral-300 px-4 py-2">
              {t.version} {quote.version} · {quoteStatusText(t, quote.status)}
              {quote.accepted_by && ` (${quote.accepted_by})`} ·{" "}
              {money(quote.quote_lines.reduce((total, { amount }) => total + Math.round(amount * 100), 0) / 100, language)}
              <a href={`/c/${contractor.slug}/presupuesto/${quote.id}`} target="_blank" className="block py-2 underline">
                {t.customerPage}
              </a>
            </li>
          ))}
        </ul>
      )}

      {notify && (
        <a
          href={notify}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-12 items-center justify-center rounded-lg border border-neutral-400 px-4 font-semibold"
        >
          {t.notify}
        </a>
      )}

      {notes.length > 0 && (
        <details>
          <summary className="min-h-8 cursor-pointer font-medium">
            {t.notesTitle} ({notes.length})
          </summary>
          {notes.map((note) => (
            <p key={note.id} className="mt-2 rounded-lg bg-neutral-100 px-4 py-3 break-words whitespace-pre-wrap">
              {note.body}
            </p>
          ))}
        </details>
      )}

      {accepted?.content && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">{t.jobDone}</h2>
          {!result?.confirmed_at && (
            <NoteForm t={t} media={REQUEST_TEXTS[language]} enquiryId={enquiry.id} kind="done" />
          )}
          {result && (
            <div className="mt-4">
              <JobDone
                key={JSON.stringify(result)}
                t={t}
                enquiryId={enquiry.id}
                result={result}
                quoted={(accepted.content as QuoteContent).materials.map(
                  ({ description, quantity, unit }) => `${quantity} ${unit} ${description}`,
                )}
              />
            </div>
          )}
        </section>
      )}

      {open && !draft && (
        <section>
          <h2 className="mb-2 text-lg font-semibold">{current ? t.afterCall : t.visitNote}</h2>
          <NoteForm t={t} media={REQUEST_TEXTS[language]} enquiryId={enquiry.id} kind={kind} />
          <StartEmpty
            t={t}
            enquiryId={enquiry.id}
            hasNotes={current ? notes.some((note) => note.kind === "call" && note.created_at > current.sent_at) : notes.length > 0}
            sent={Boolean(current)}
          />
        </section>
      )}

      {open && draft && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">
            {t.draftTitle} · {t.version} {draft.version}
          </h2>
          <QuoteEditor
            key={JSON.stringify(draft.content)}
            t={t}
            language={language}
            quoteId={draft.id}
            content={draft.content as QuoteContent}
            before={(current?.content as QuoteContent | undefined) ?? null}
            book={book.map(({ name, unit, unit_price, price_date }) => ({ name, unit, unit_price, price_date }))}
          />
          <details className="mt-4 rounded-lg border border-neutral-300 p-4">
            <summary className="cursor-pointer font-medium">{t.anotherNote}</summary>
            <p className="my-2 text-sm text-red-700">{t.anotherNoteHint}</p>
            <NoteForm t={t} media={REQUEST_TEXTS[language]} enquiryId={enquiry.id} kind={kind} />
          </details>
        </section>
      )}
      {open && current && <LoseQuote t={t} quoteId={current.id} open={false} />}
    </main>
  );
}
