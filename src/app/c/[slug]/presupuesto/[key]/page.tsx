import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brandMetadata, brandViewport } from "@/lib/brand-metadata";
import { getContractor } from "@/lib/contractor";
import { loadCustomerQuote } from "@/lib/customer-quote";
import { depositText, lineDetail, money, showDay, showMoment } from "@/lib/money-texts";
import { REQUEST_TEXTS } from "@/lib/request-texts";
import { BrandHeader, brandColours } from "../../brand-header";
import { AcceptForm } from "./accept-form";
import { MarkupForm } from "./markup-form";

export const instant = false;

type Props = PageProps<"/c/[slug]/presupuesto/[key]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  // The address is the key to the quote, so keep it out of search engines and other sites.
  return { ...(await brandMetadata((await params).slug)), robots: { index: false }, referrer: "no-referrer" };
}

export async function generateViewport({ params }: Props) {
  return brandViewport((await params).slug);
}

export default async function CustomerQuotePage({ params }: Props) {
  const { slug, key } = await params;
  const [contractor, quote] = await Promise.all([getContractor(slug), loadCustomerQuote(slug, key)]);
  if (!contractor || !quote) notFound();
  const { language } = quote;
  const t = REQUEST_TEXTS[language];

  return (
    <>
      <BrandHeader contractor={contractor} />
      <main lang={language} className="mx-auto flex w-full max-w-lg flex-col gap-6 p-5 pb-16">
        <div>
          <h1 className="text-2xl font-bold">{t.quote}</h1>
          {quote.title && <p className="text-lg">{quote.title}</p>}
        </div>
        {quote.status === "superseded" && (
          <p className="rounded-lg bg-amber-50 px-4 py-3">
            {t.quoteReplaced}{" "}
            {!quote.forClient && (
              <a href={`/c/${slug}/solicitud/${quote.enquiry_id}`} className="font-semibold underline">
                {t.seeRequest}
              </a>
            )}
          </p>
        )}
        {quote.expired && <p className="rounded-lg bg-amber-50 px-4 py-3">{t.quoteExpired}</p>}

        {quote.accepted_at && (
          <div className="rounded-lg bg-green-50 px-4 py-3">
            <p className="font-semibold">
              {t.acceptedBy
                .replace("{name}", () => quote.accepted_by!)
                .replace("{time}", showMoment(quote.accepted_at, language))}
            </p>
            <p>{t.accepted.replace("{name}", () => contractor.name)}</p>
          </div>
        )}

        <dl>
          {quote.lines.map((line, index) => {
            const detail = lineDetail(line, language);
            return (
              <div key={index} className="flex justify-between gap-4 border-t border-neutral-200 py-2">
                <dt className="min-w-0 break-words">
                  {line.description}
                  {detail && <span className="block text-sm text-neutral-600">{detail}</span>}
                  {line.priceDate && (
                    <span className="block text-sm text-neutral-600">
                      {t.priceDate} {showDay(line.priceDate, language)}
                    </span>
                  )}
                </dt>
                <dd className="shrink-0 text-right tabular-nums">{money(line.cents / 100, language)}</dd>
              </div>
            );
          })}
          <div className="flex justify-between gap-4 border-t-2 border-neutral-900 py-3 text-xl font-bold">
            <dt>{t.total}</dt>
            <dd className="tabular-nums">{money(quote.totalCents / 100, language)}</dd>
          </div>
        </dl>

        <Points title={t.included} items={quote.inclusions} />
        <Points title={t.notIncluded} items={quote.exclusions} />
        <Points title={t.risks} items={quote.risks} />
        <section>
          <h2 className="font-semibold">{t.deposit}</h2>
          <p className="break-words whitespace-pre-wrap">
            {depositText(quote, t.noDeposit, language)}
          </p>
        </section>
        {quote.valid_until && (
          <p>
            {t.validUntil} <strong>{showDay(quote.valid_until, language)}</strong>
          </p>
        )}

        {quote.canAccept && (
          <AcceptForm
            slug={slug}
            quoteKey={key}
            language={language}
            colours={brandColours(contractor)}
            name={quote.customerName}
          />
        )}
        <a
          href={`/c/${slug}/presupuesto/${key}/pdf`}
          target="_blank"
          className="flex min-h-12 items-center justify-center rounded-lg border border-neutral-400 px-4 font-semibold"
        >
          {t.downloadPdf}
        </a>
        <p className="text-sm text-neutral-600">{t.notInvoice}</p>

        {quote.isManager && quote.canAccept && (
          <MarkupForm
            slug={slug}
            quoteKey={key}
            clientKey={quote.markup_percent === null ? null : quote.client_key}
            language={language}
            colours={brandColours(contractor)}
            percent={quote.markup_percent}
            approver={quote.secondApprover}
          />
        )}
      </main>
    </>
  );
}

function Points({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <section>
      <h2 className="font-semibold">{title}</h2>
      <ul className="list-disc pl-5">
        {items.map((item, index) => (
          <li key={index} className="break-words">
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}
