import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { getOwnerContractor } from "@/lib/owner-auth";
import type { Language } from "@/lib/contractor";
import { notifyLink } from "@/lib/notify-link";
import { ownerTexts, statusText, type OwnerTexts } from "@/lib/owner-texts";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { Visit } from "@/lib/visit";
import { OfferVisit } from "../offer-visit";
import { ContactMode } from "./contact-mode";
import { REQUEST_TEXTS } from "@/lib/request-texts";
import { ReadAgain } from "./read-again";
import { ReplyBox } from "./reply-box";

export const metadata: Metadata = {
  title: "Solicitudes",
  robots: { index: false },
  referrer: "no-referrer",
};
export const instant = false;
export const maxDuration = 300;

const MAX = 30;
const CAN_VISIT = ["estimating", "estimate_sent", "visit_booked"];
const CAN_QUOTE = [...CAN_VISIT, "quote_sent", "accepted"];
const LINK_SECONDS = 60 * 60;
const LANGUAGES: Record<string, string> = {
  es: "Español",
  en: "Inglés",
  de: "Alemán",
  sv: "Sueco",
  fi: "Finés",
  fr: "Francés",
};

type Customer = { id: string; contact_mode: string; name: string; phone: string | null; email: string | null; language: string; type: string };
type Message = {
  id: string;
  sender: "customer" | "owner" | "ai";
  status: "draft" | "sent" | "discarded";
  source: "text" | "voice" | "video";
  original_text: string;
  original_language: string;
  owner_translation: string | null;
  owner_translation_language: string | null;
  created_at: string;
};
const SOURCES = { text: null, voice: "Nota de voz", video: "Vídeo" };

async function loadEnquiries(contractorId: string) {
  const { data, error, count } = await supabaseAdmin()
    .from("enquiries")
    .select(
      "id, created_at, processing, status, triage, triage_reason, location, latitude, longitude, floor, has_lift, parking_nearby, unloading_notes, gated_community, access_notes, media_paths, visit_wish, visits(id, kind, status, slots, chosen), quotes(accepted_by, accepted_at), customers(id, contact_mode, name, phone, email, language, type), messages(id, sender, status, source, original_text, original_language, owner_translation, owner_translation_language, created_at)",
      { count: "exact" },
    )
    .eq("contractor_id", contractorId)
    .neq("visits.status", "replaced")
    .eq("quotes.status", "accepted")
    .order("created_at", { ascending: false })
    .limit(MAX);
  if (error) throw error;

  // Links to the private files that stop working after an hour.
  const paths = data.flatMap((enquiry) => enquiry.media_paths as string[]);
  const links = new Map<string, string>();
  if (paths.length) {
    const signed = await supabaseAdmin().storage.from("enquiry-media").createSignedUrls(paths, LINK_SECONDS);
    if (signed.error) throw signed.error;
    for (const { path, signedUrl } of signed.data) if (path && signedUrl) links.set(path, signedUrl);
  }

  return {
    total: count ?? data.length,
    enquiries: data.map(({ customers, messages, media_paths, ...enquiry }) => {
      const files = (kind: string) =>
        (media_paths as string[])
          .filter((path) => path.split("/").pop()!.startsWith(`${kind}-`))
          .flatMap((path) => links.get(path) ?? []);
      return {
        ...enquiry,
        customer: customers as unknown as Customer,
        messages: (messages as Message[])
          .filter(({ status, original_text }) => status !== "discarded" && original_text)
          .sort((a, b) => a.created_at.localeCompare(b.created_at)),
        photos: files("photo"),
        videos: files("video"),
        voices: files("voice"),
      };
    }),
  };
}

const showWhen = (date: string) =>
  new Date(date).toLocaleString("es-ES", {
    timeZone: "Europe/Madrid",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const yesNo = (value: boolean | null) => (value === null ? null : value ? "Sí" : "No");

export default async function EnquiriesPage() {
  const { id, slug, name, owner_language } = await getOwnerContractor();
  const t = ownerTexts(owner_language);
  const { enquiries, total } = await loadEnquiries(id);
  const notify = await Promise.all(enquiries.map((enquiry) => notifyLink({ name, slug }, enquiry.customer, enquiry.id)));

  return (
    <main className="mx-auto w-full max-w-2xl p-5 pb-16">
      <h1 className="mb-2 text-2xl font-bold">{t.requests} ({total})</h1>
      {total > MAX && <p className="mb-2 text-neutral-600">Se muestran las {MAX} más recientes.</p>}
      {total === 0 && <p>{t.noRequests}</p>}
      <ul className="mt-5 flex flex-col gap-4">
        {enquiries.map((enquiry, index) => {
          const { customer } = enquiry;
          const counts = [
            enquiry.photos.length && `${enquiry.photos.length} ${enquiry.photos.length === 1 ? "foto" : "fotos"}`,
            enquiry.videos.length && "vídeo",
            enquiry.voices.length && "nota de voz",
          ].filter(Boolean);
          const place = enquiry.latitude === null ? enquiry.location : `${enquiry.latitude},${enquiry.longitude}`;

          return (
            <li key={enquiry.id}>
              <details open={index === 0} className="rounded-xl border border-neutral-300">
                <summary className="cursor-pointer p-4">
                  <span className="text-lg font-semibold break-words">{customer.name}</span>
                  <span className="ml-2 rounded bg-neutral-100 px-2 py-1 text-sm font-medium">
                    {statusText(t, enquiry.status, enquiry.triage)}
                  </span>
                  <span className="block text-sm text-neutral-600">
                    {[showWhen(enquiry.created_at), LANGUAGES[customer.language], ...counts].join(" · ")}
                  </span>
                </summary>
                <div className="flex flex-col gap-5 border-t border-neutral-300 p-4">
                  {enquiry.processing === "working" && (
                    <p className="rounded-lg bg-neutral-100 px-4 py-3">
                      Transcribiendo y traduciendo. Vuelve a cargar la página en un minuto.
                    </p>
                  )}
                  {(enquiry.processing === "failed" || enquiry.processing === "pending") && (
                    <ReadAgain enquiryId={enquiry.id} failed={enquiry.processing === "failed"} />
                  )}
                  {enquiry.triage_reason && <p className="rounded-lg bg-neutral-100 px-4 py-3">{enquiry.triage_reason}</p>}
                  {enquiry.messages.map((message) => (
                    <MessageText key={message.id} t={t} message={message} />
                  ))}

                  {enquiry.voices.map((url) => (
                    <audio key={url} src={url} controls preload="metadata" className="w-full" />
                  ))}
                  {enquiry.photos.length > 0 && (
                    <ul className="grid grid-cols-3 gap-2">
                      {enquiry.photos.map((url, number) => (
                        <li key={url}>
                          <a href={url} target="_blank" rel="noopener noreferrer">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={url}
                              alt={`Foto ${number + 1}`}
                              loading="lazy"
                              className="aspect-square w-full rounded-lg object-cover"
                            />
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                  {enquiry.videos.map((url) => (
                    <div key={url}>
                      <video src={url} controls playsInline preload="metadata" className="max-h-96 w-full rounded-lg bg-black" />
                      <a href={url} target="_blank" rel="noopener noreferrer" className="inline-block py-3 underline">
                        Abrir el vídeo
                      </a>
                    </div>
                  ))}

                  <ReplyBox t={t} media={REQUEST_TEXTS[owner_language as Language]} enquiryId={enquiry.id} />
                  <a
                    href={notify[index]}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-12 items-center justify-center rounded-lg border border-neutral-400 px-4 font-semibold"
                  >
                    {t.notify}
                  </a>
                  {enquiry.quotes.map((quote) => (
                    <p key={quote.accepted_at} className="rounded-lg bg-green-50 px-4 py-3 font-semibold">
                      {t.statusAccepted}: {quote.accepted_by}, {showWhen(quote.accepted_at)}
                    </p>
                  ))}
                  {CAN_VISIT.includes(enquiry.status) && (
                    <section>
                      <h2 className="mb-2 font-medium">{t.visitTitle}</h2>
                      <OfferVisit
                        t={t}
                        language={owner_language}
                        enquiryId={enquiry.id}
                        wish={enquiry.visit_wish}
                        visit={(enquiry.visits[0] as Visit | undefined) ?? null}
                      />
                    </section>
                  )}
                  {CAN_QUOTE.includes(enquiry.status) && (
                    <Link
                      href={`/owner/presupuesto/${enquiry.id}`}
                      prefetch={false}
                      className="flex min-h-12 items-center justify-center rounded-lg bg-neutral-900 px-4 font-semibold text-white"
                    >
                      {t.quote}
                    </Link>
                  )}
                  <ContactMode t={t} customerId={customer.id} mode={customer.contact_mode} />
                  <a href={`/c/${slug}/solicitud/${enquiry.id}`} target="_blank" className="py-2 underline">
                    {t.customerPage}
                  </a>

                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
                    <Fact label="WhatsApp">
                      {customer.phone && (
                        <a
                          href={`https://wa.me/${customer.phone.replace(/\D/g, "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline"
                        >
                          {customer.phone}
                        </a>
                      )}
                    </Fact>
                    <Fact label="Email">
                      {customer.email && (
                        <a href={`mailto:${customer.email}`} className="break-all underline">
                          {customer.email}
                        </a>
                      )}
                    </Fact>
                    <Fact label="Cliente">
                      {customer.type === "property_manager" ? "Administrador/a de fincas" : "Propietario/a"}
                    </Fact>
                    <Fact label="Dirección">{enquiry.location}</Fact>
                    <Fact label="Mapa">
                      {place && (
                        <a
                          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline"
                        >
                          {enquiry.latitude === null ? "Buscar la dirección" : "Ver la ubicación enviada"}
                        </a>
                      )}
                    </Fact>
                    <Fact label="Planta">{enquiry.floor}</Fact>
                    <Fact label="Ascensor">{yesNo(enquiry.has_lift)}</Fact>
                    <Fact label="Aparcar cerca">{yesNo(enquiry.parking_nearby)}</Fact>
                    <Fact label="Descarga">{enquiry.unloading_notes}</Fact>
                    <Fact label="Urb. cerrada">{yesNo(enquiry.gated_community)}</Fact>
                    <Fact label="Entrada">{enquiry.access_notes}</Fact>
                  </dl>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </main>
  );
}

// The owner's language first, with the customer's own words one tap away.
function MessageText({ t, message }: { t: OwnerTexts; message: Message }) {
  const { original_text, original_language, owner_translation, owner_translation_language } = message;
  const translated = owner_translation !== null && original_language !== owner_translation_language;
  const from = message.sender === "ai" ? t.assistant : message.sender === "owner" ? t.me : null;
  return (
    <div className={from ? "rounded-lg bg-neutral-100 px-4 py-3" : ""}>
      {from && (
        <p className="text-sm font-medium text-neutral-600">
          {from}
          {message.status === "draft" && ` · ${t.draft}`}
        </p>
      )}
      {SOURCES[message.source] && (
        <p className="text-sm font-medium text-neutral-600">{SOURCES[message.source]}</p>
      )}
      <p lang={translated ? owner_translation_language! : original_language} className="break-words whitespace-pre-wrap">
        {translated ? owner_translation : original_text}
      </p>
      {translated && (
        <details>
          <summary className="flex min-h-12 cursor-pointer items-center text-sm underline">
            Ver original ({(LANGUAGES[original_language] ?? original_language).toLowerCase()})
          </summary>
          <p lang={original_language} className="border-l-4 border-neutral-300 pl-3 break-words whitespace-pre-wrap">
            {original_text}
          </p>
        </details>
      )}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  if (!children) return null;
  return (
    <>
      <dt className="text-neutral-600">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  );
}
