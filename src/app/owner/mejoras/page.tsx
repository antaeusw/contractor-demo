import type { Metadata } from "next";
import { loadSuggestions } from "@/lib/improvements";
import { localeOf } from "@/lib/money-texts";
import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerTexts } from "@/lib/owner-texts";
import type { QuoteContent } from "@/lib/quote-content";
import { quoteChanges } from "@/lib/quote-diff";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { DecideButtons } from "./decide-buttons";

export const metadata: Metadata = { title: "Mejoras", robots: { index: false } };
export const instant = false;

export default async function ImprovementsPage() {
  const contractor = await getOwnerContractor();
  const language = contractor.owner_language;
  const t = ownerTexts(language);
  const [suggestions, quotes] = await Promise.all([
    loadSuggestions(contractor.id),
    supabaseAdmin()
      .from("quotes")
      .select("status, lost_reason, content, ai_content, enquiries!inner(contractor_id)")
      .eq("enquiries.contractor_id", contractor.id)
      .not("sent_at", "is", null)
      .order("sent_at", { ascending: false })
      .limit(200),
  ]);
  if (quotes.error) throw quotes.error;

  // How often the owner corrects the AI's draft, without counting the total itself.
  const drafted = quotes.data.filter(({ content, ai_content }) => content && ai_content);
  const edits = drafted.map(
    ({ content, ai_content }) =>
      quoteChanges(ai_content as QuoteContent, content as QuoteContent, t, String).filter(({ label }) => label !== t.total).length,
  );
  const reasons = [
    ["price", t.lostPrice],
    ["timing", t.lostTiming],
    ["other_company", t.lostOtherCompany],
    ["other", t.lostOther],
  ].map(([key, label]) => ({ label, count: quotes.data.filter(({ lost_reason }) => lost_reason === key).length }));
  const number = (value: number) => value.toLocaleString(localeOf(language), { maximumFractionDigits: 2 });
  const fill = (text: string, values: Record<string, string>) =>
    text.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);

  return (
    <main lang={language} className="mx-auto flex w-full max-w-2xl flex-col gap-5 p-5 pb-16">
      <div>
        <h1 className="mb-2 text-2xl font-bold">{t.improvements}</h1>
        <p className="text-neutral-600">{suggestions.length ? t.improvementsIntro : t.noImprovements}</p>
      </div>
      {suggestions.map((item) => (
        <section key={item.serviceId} className="rounded-xl border border-neutral-300 p-4">
          <h2 className="text-lg font-semibold">{item.name[language] ?? item.name.es}</h2>
          <p>
            {fill(t.suggestionFacts, {
              n: String(item.jobs),
              actual: number(item.actual),
              quoted: number(item.quoted),
            })}
          </p>
          <p className="mt-1 font-medium">
            {fill(t.suggestionAsk, { before: number(item.before), after: number(item.after), unit: item.unit })}
          </p>
          <DecideButtons t={t} serviceId={item.serviceId} after={item.after} />
        </section>
      ))}
      <section>
        <h2 className="text-lg font-semibold">{t.yourEdits}</h2>
        <p>
          {fill(t.editsText, {
            quotes: String(drafted.length),
            unchanged: String(edits.filter((count) => count === 0).length),
            changes: String(edits.reduce((total, count) => total + count, 0)),
          })}
        </p>
      </section>
      <section>
        <h2 className="text-lg font-semibold">{t.lostTitle}</h2>
        <ul>
          {reasons.map(({ label, count }) => (
            <li key={label}>
              {label}: {count}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
