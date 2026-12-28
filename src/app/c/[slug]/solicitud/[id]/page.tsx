import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { brandMetadata, brandViewport } from "@/lib/brand-metadata";
import { getContractor, type Language } from "@/lib/contractor";
import type { Breakdown } from "@/lib/estimate";
import { REQUEST_TEXTS } from "@/lib/request-texts";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { openSlots, type Visit } from "@/lib/visit";
import { BrandHeader, brandColours } from "../../brand-header";
import { BookVisit } from "./book-visit";
import { EstimateView } from "./estimate-view";
import { Refresh } from "./refresh";
import { ReplyForm } from "./reply-form";
import { VisitView } from "./visit-view";

export const instant = false;
// Reading a reply runs after it is sent.
export const maxDuration = 300;

type Props = PageProps<"/c/[slug]/solicitud/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  // The address is the customer's key, so keep it out of search engines and other sites.
  return { ...(await brandMetadata((await params).slug)), robots: { index: false }, referrer: "no-referrer" };
}

export async function generateViewport({ params }: Props) {
  return brandViewport((await params).slug);
}

async function loadEnquiry(slug: string, id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  // Only what this customer may see: never drafts or notes for the owner.
  const { data, error } = await supabaseAdmin()
    .from("enquiries")
    .select(
      "id, status, processing, visit_wish, estimates(low, high, breakdown, created_at), visits(id, kind, status, slots, chosen), quotes(id, version, status), customers(language), contractors!inner(slug), messages(id, sender, original_text, customer_translation, photo_count, created_at)",
    )
    .eq("id", id)
    .eq("contractors.slug", slug)
    .eq("messages.status", "sent")
    .eq("estimates.status", "sent") // approved by the owner, or auto-send
    .neq("visits.status", "replaced")
    .in("quotes.status", ["sent", "accepted"]) // never a draft
    .order("created_at", { referencedTable: "messages" })
    .maybeSingle();
  if (error) throw error;
  return data;
}

export default async function EnquiryPage({ params }: Props) {
  const { slug, id } = await params;
  const [contractor, enquiry] = await Promise.all([getContractor(slug), loadEnquiry(slug, id)]);
  if (!contractor || !enquiry) notFound();

  const { language } = enquiry.customers as unknown as { language: Language };
  const texts = REQUEST_TEXTS[language];
  const fill = (text: string) => text.replaceAll("{name}", () => contractor.name);
  const estimate = [...enquiry.estimates].sort((a, b) => a.created_at.localeCompare(b.created_at)).at(-1);
  const latestVisit = enquiry.visits[0] as Visit | undefined; // at most one is not replaced
  const slots = latestVisit ? openSlots(latestVisit) : [];
  const visit = latestVisit && (latestVisit.status === "booked" || slots.length > 0) ? latestVisit : null;
  const quote = [...enquiry.quotes].sort((a, b) => a.version - b.version).at(-1);
  const canBook = enquiry.status === "estimate_sent" && !visit;
  const reading = enquiry.processing === "pending" || enquiry.processing === "working";
  const closed = enquiry.status === "declined" || enquiry.status === "closed";
  const asked = enquiry.messages.at(-1)?.sender !== "customer" && enquiry.messages.length > 0;

  return (
    <>
      <BrandHeader contractor={contractor} />
      <main lang={language} className="mx-auto w-full max-w-lg p-5 pb-16">
        <h1 className="mb-5 text-2xl font-bold">{texts.yourRequest}</h1>
        <ol className="flex flex-col gap-4">
          {enquiry.messages.map((message) => {
            const mine = message.sender === "customer";
            return (
              <li key={message.id} className={`max-w-[88%] ${mine ? "self-end" : "self-start"}`}>
                <p className={`mb-1 text-sm text-neutral-600 ${mine ? "text-right" : ""}`}>
                  {mine ? texts.you : message.sender === "ai" ? fill(texts.assistant) : contractor.name}
                </p>
                <div
                  className={`rounded-2xl px-4 py-3 break-words whitespace-pre-wrap ${mine ? "" : "bg-neutral-100"}`}
                  style={mine ? brandColours(contractor) : undefined}
                >
                  {message.customer_translation ?? message.original_text}
                  {message.photo_count > 0 && (
                    <p>{texts.photoCount.replace("{n}", String(message.photo_count))}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        {quote && (
          <Link
            href={`/c/${slug}/presupuesto/${quote.id}`}
            prefetch={false}
            className="mt-6 flex min-h-14 items-center justify-center rounded-lg px-4 text-lg font-semibold"
            style={brandColours(contractor)}
          >
            {texts.quote}
          </Link>
        )}

        {estimate && !quote && (
          <EstimateView breakdown={estimate.breakdown as Breakdown} language={language}>
            {canBook &&
              (enquiry.visit_wish ? (
                <p className="font-medium">{fill(texts.wishSent)}</p>
              ) : (
                <BookVisit slug={slug} enquiryId={enquiry.id} language={language} colours={brandColours(contractor)} />
              ))}
          </EstimateView>
        )}

        {visit && !closed && (
          <VisitView
            key={visit.id}
            slug={slug}
            enquiryId={enquiry.id}
            language={language}
            colours={brandColours(contractor)}
            visit={visit}
            slots={slots}
          />
        )}

        {reading && <Refresh />}
        <p role="status" className="my-6 text-neutral-700">
          {closed ? texts.ended : reading ? texts.reading : !asked && !estimate && !visit && !quote && fill(texts.waiting)}
        </p>
        {!closed && (
          <ReplyForm slug={slug} enquiryId={enquiry.id} language={language} colours={brandColours(contractor)} open={asked && !estimate && !visit && !quote} />
        )}
      </main>
    </>
  );
}
