import "server-only";
import { z } from "zod";
import type { Language } from "./contractor";
import type { QuoteLine } from "./quote";
import { lineNames } from "./money-texts";
import { spanishDate } from "./quote-content";
import { supabaseAdmin } from "./supabase-admin";

export type ShownLine = {
  type: QuoteLine["line_type"] | "markup";
  description: string;
  quantity: number | null;
  unit: string | null;
  unitPrice: number | null;
  percent: number | null;
  priceDate: string | null;
  cents: number;
};

// A sent quote, found with the customer's key or with the key a property manager
// passes on to their own client. The client's version includes the manager's fee.
export async function loadCustomerQuote(slug: string, key: string) {
  if (!z.uuid().safeParse(key).success) return null;
  const { data, error } = await supabaseAdmin()
    .from("quotes")
    .select(
      "id, enquiry_id, version, status, inclusions, exclusions, risks, valid_until, deposit_percent, deposit_terms, accepted_by, accepted_at, client_key, markup_percent, sent_at, quote_lines(position, line_type, description, quantity, unit, unit_price, percent, amount, price_date), enquiries!inner(status, contractor_id, customers(name, language, type, second_approver_name), contractors!inner(slug), service_templates(name))",
    )
    .or(`id.eq.${key},client_key.eq.${key}`)
    .eq("enquiries.contractors.slug", slug)
    .in("status", ["sent", "accepted", "superseded", "declined", "expired"])
    .not("sent_at", "is", null)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const enquiry = data.enquiries as unknown as {
    status: string;
    contractor_id: string;
    customers: { name: string; language: Language; type: string; second_approver_name: string | null };
    service_templates: { name: Record<string, string> } | null;
  };
  const forClient = data.client_key === key;
  // The client's link works only once the manager has set the fee.
  if (forClient && data.markup_percent === null) return null;

  const { language } = enquiry.customers;
  let lines: ShownLine[] = [...data.quote_lines]
    .sort((a, b) => a.position - b.position)
    .map((line) => ({
      type: line.line_type,
      description: line.description,
      quantity: line.quantity,
      unit: line.unit,
      unitPrice: line.unit_price,
      percent: line.percent,
      priceDate: line.price_date,
      cents: Math.round(line.amount * 100),
    }));
  if (forClient && data.markup_percent! > 0) lines = withMarkup(lines, data.markup_percent!, language);

  return {
    ...data,
    contractorId: enquiry.contractor_id,
    forClient,
    isManager: enquiry.customers.type === "property_manager" && !forClient,
    customerName: forClient ? "" : enquiry.customers.name, // never shown to someone else's client
    secondApprover: enquiry.customers.second_approver_name,
    language,
    title: enquiry.service_templates?.name[language] ?? enquiry.service_templates?.name.es ?? null,
    lines,
    totalCents: lines.reduce((total, { cents }) => total + cents, 0),
    canAccept:
      data.status === "sent" && enquiry.status === "quote_sent" && (!data.valid_until || data.valid_until >= spanishDate()),
    expired: data.status === "expired" || (data.status === "sent" && data.valid_until !== null && data.valid_until < spanishDate()),
  };
}
export type CustomerQuote = NonNullable<Awaited<ReturnType<typeof loadCustomerQuote>>>;

// The manager's fee goes on everything before IVA, and IVA is worked out again.
export function withMarkup(lines: ShownLine[], percent: number, language: string): ShownLine[] {
  const share = (cents: number, value: number) => Math.round((cents * Math.round(value * 100)) / 10_000);
  const net = lines.filter(({ type }) => type !== "iva");
  const before = net.reduce((total, { cents }) => total + cents, 0);
  const fee = share(before, percent);
  return [
    ...net,
    {
      type: "markup",
      description: lineNames(language).markup,
      quantity: null,
      unit: null,
      unitPrice: null,
      percent,
      priceDate: null,
      cents: fee,
    },
    ...lines.filter(({ type }) => type === "iva").map((line) => ({ ...line, cents: share(before + fee, line.percent!) })),
  ];
}
