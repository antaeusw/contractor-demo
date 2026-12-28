import type { Language } from "./contractor";
import type { QuoteLine } from "./quote";

const LOCALES: Record<Language, string> = {
  es: "es-ES",
  en: "en-GB",
  de: "de-DE",
  sv: "sv-SE",
  fi: "fi-FI",
  fr: "fr-FR",
};
export const localeOf = (language: string) => LOCALES[language as Language] ?? "es-ES";

export const money = (value: number, language: string) =>
  value.toLocaleString(localeOf(language), { style: "currency", currency: "EUR", useGrouping: true });
export const moneyRange = (low: number, high: number, language: string) =>
  low === high ? money(low, language) : `${money(low, language)} – ${money(high, language)}`;

type Names = Record<QuoteLine["line_type"] | "markup", string>;
const NAMES: Record<Language, Names> = {
  es: {
    materials: "Materiales",
    materials_handling: "Gestión de materiales",
    setup_cleanup: "Preparación y limpieza",
    labour: "Mano de obra",
    ohp: "Gastos generales y beneficio",
    iva: "IVA",
    markup: "Honorarios de gestión",
  },
  en: {
    materials: "Materials",
    materials_handling: "Materials handling",
    setup_cleanup: "Setup and clean-up",
    labour: "Labour",
    ohp: "Overheads and profit",
    iva: "IVA (Spanish VAT)",
    markup: "Management fee",
  },
  de: {
    materials: "Material",
    materials_handling: "Materialbeschaffung",
    setup_cleanup: "Vorbereitung und Reinigung",
    labour: "Arbeitszeit",
    ohp: "Gemeinkosten und Gewinn",
    iva: "IVA (spanische MwSt.)",
    markup: "Verwaltungsgebühr",
  },
  sv: {
    materials: "Material",
    materials_handling: "Materialhantering",
    setup_cleanup: "Förberedelse och städning",
    labour: "Arbete",
    ohp: "Omkostnader och vinst",
    iva: "IVA (spansk moms)",
    markup: "Förvaltningsarvode",
  },
  fi: {
    materials: "Materiaalit",
    materials_handling: "Materiaalien hankinta",
    setup_cleanup: "Valmistelu ja siivous",
    labour: "Työ",
    ohp: "Yleiskulut ja kate",
    iva: "IVA (Espanjan alv)",
    markup: "Hallinnointipalkkio",
  },
  fr: {
    materials: "Matériaux",
    materials_handling: "Gestion des matériaux",
    setup_cleanup: "Préparation et nettoyage",
    labour: "Main-d'œuvre",
    ohp: "Frais généraux et bénéfice",
    iva: "IVA (TVA espagnole)",
    markup: "Honoraires de gestion",
  },
};
export const lineNames = (language: string) => NAMES[language as Language] ?? NAMES.es;

const PIECES: Record<Language, string> = { es: "ud", en: "pcs", de: "Stk.", sv: "st", fi: "kpl", fr: "u." };

// "15 m × 1,25 €" or "25 %", for the small print under a quote line.
export function lineDetail(
  line: { quantity: number | null; unit: string | null; unitPrice: number | null; percent: number | null },
  language: string,
) {
  const number = (value: number) => value.toLocaleString(localeOf(language), { maximumFractionDigits: 4 });
  if (line.percent !== null) return `${number(line.percent)} %`;
  if (line.quantity === null || line.unitPrice === null) return "";
  const unit = line.unit === "ud" ? (PIECES[language as Language] ?? "ud") : line.unit;
  return `${number(line.quantity)} ${unit ?? ""} × ${money(line.unitPrice, language)}`;
}

// A YYYY-MM-DD date in words.
export const showDay = (date: string, language: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString(localeOf(language), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

// A moment in Spanish time, with the year.
export const showMoment = (at: string, language: string) =>
  new Date(at).toLocaleString(localeOf(language), {
    timeZone: "Europe/Madrid",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export function depositText(
  quote: { totalCents: number; deposit_percent: number | null; deposit_terms: string | null },
  none: string,
  language: string,
) {
  const { totalCents, deposit_percent: percent, deposit_terms: terms } = quote;
  const cents = Math.round((totalCents * (percent ?? 0)) / 100);
  const amount = percent
    ? `${percent.toLocaleString(localeOf(language))} % (${money(cents / 100, language)})`
    : "";
  return [amount, terms].filter(Boolean).join("\n") || none;
}
