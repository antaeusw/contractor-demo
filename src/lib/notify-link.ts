import "server-only";
import { headers } from "next/headers";
import type { Language } from "./contractor";
import { REQUEST_TEXTS } from "./request-texts";

// A ready-written WhatsApp message (or email) with the customer's page. The owner
// sends it from their own phone: the app itself sends nothing.
export async function notifyLink(
  contractor: { name: string; slug: string },
  customer: { phone: string | null; email: string | null; language: string },
  enquiryId: string,
) {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host") ?? "";
  const url = `${/^localhost(:|$)/.test(host) ? "http" : "https"}://${host}/c/${contractor.slug}/solicitud/${enquiryId}`;
  const text = REQUEST_TEXTS[customer.language as Language].newsMessage
    .replace("{name}", () => contractor.name)
    .replace("{url}", () => url);
  if (customer.phone) return `https://wa.me/${customer.phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
  return `mailto:${customer.email}?subject=${encodeURIComponent(contractor.name)}&body=${encodeURIComponent(text)}`;
}
