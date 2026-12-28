import "server-only";
import type { Language } from "./contractor";
import { lineNames } from "./money-texts";
import { quoteTotals, type QuoteContent } from "./quote-content";
import { supabaseAdmin } from "./supabase-admin";
import { translate } from "./translate";

// Translates the texts for the customer, then saves every line and sends the quote.
// The owner has approved exactly this content. False if the quote no longer waits.
export async function sendQuote(contractorId: string, quoteId: string, content: QuoteContent, language: Language) {
  const { materials, inclusions, exclusions, risks, depositTerms } = content;
  const names = materials.map(({ description }) => description);
  const texts = [...names, ...inclusions, ...exclusions, ...risks, ...(depositTerms ? [depositTerms] : [])];
  const translated = (await translate(texts, language)).map(({ translation }) => translation);
  const take = (count: number) => translated.splice(0, count);
  const materialNames = take(names.length);
  const customer = {
    inclusions: take(inclusions.length),
    exclusions: take(exclusions.length),
    risks: take(risks.length),
    depositTerms: translated[0] ?? "",
  };

  const labels = lineNames(language);
  const lines = quoteTotals(content).lines.map((line, position) => {
    const type = line.line_type;
    const hours = type === "setup_cleanup" ? content.setupHours : type === "labour" ? content.labourHours : null;
    const percent = {
      materials: null,
      setup_cleanup: null,
      labour: null,
      materials_handling: content.materialsHandlingPercent,
      ohp: content.ohpPercent,
      iva: content.ivaPercent,
    }[type];
    const item = type === "materials" ? materials[position] : null;
    return {
      position: position + 1,
      line_type: type,
      description: item ? materialNames[position] : labels[type],
      quantity: item?.quantity ?? hours,
      unit: item?.unit ?? (hours === null ? null : "h"),
      unit_price: item?.unitPrice ?? (hours === null ? null : content.hourlyRate),
      percent,
      amount: line.cents / 100,
      price_date: line.price_date ?? null,
    };
  });

  const { data, error } = await supabaseAdmin().rpc("send_quote", {
    p_quote: quoteId,
    p_contractor: contractorId,
    p_content: content,
    p_texts: customer,
    p_lines: lines,
  });
  if (error) throw error;
  return data === true;
}
