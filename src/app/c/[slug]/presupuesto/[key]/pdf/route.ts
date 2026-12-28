import { getContractor } from "@/lib/contractor";
import { loadCustomerQuote } from "@/lib/customer-quote";
import { quotePdf } from "@/lib/quote-pdf";

export async function GET(_request: Request, { params }: RouteContext<"/c/[slug]/presupuesto/[key]/pdf">) {
  const { slug, key } = await params;
  const [contractor, quote] = await Promise.all([getContractor(slug), loadCustomerQuote(slug, key)]);
  if (!contractor || !quote) return new Response("Not found", { status: 404 });
  const file = await quotePdf(contractor, quote);
  return new Response(Buffer.from(file), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${contractor.slug}-${quote.version}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
      "Referrer-Policy": "no-referrer",
    },
  });
}
