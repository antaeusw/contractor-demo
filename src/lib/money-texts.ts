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

type Names = Record<QuoteLine["line_type"], string>;
const NAMES: Record<Language, Names> = {
  es: {
    materials: "Materiales",
    materials_handling: "Gestión de materiales",
    setup_cleanup: "Preparación y limpieza",
    labour: "Mano de obra",
    ohp: "Gastos generales y beneficio",
    iva: "IVA",
  },
  en: {
    materials: "Materials",
    materials_handling: "Materials handling",
    setup_cleanup: "Setup and clean-up",
    labour: "Labour",
    ohp: "Overheads and profit",
    iva: "IVA (Spanish VAT)",
  },
  de: {
    materials: "Material",
    materials_handling: "Materialbeschaffung",
    setup_cleanup: "Vorbereitung und Reinigung",
    labour: "Arbeitszeit",
    ohp: "Gemeinkosten und Gewinn",
    iva: "IVA (spanische MwSt.)",
  },
  sv: {
    materials: "Material",
    materials_handling: "Materialhantering",
    setup_cleanup: "Förberedelse och städning",
    labour: "Arbete",
    ohp: "Omkostnader och vinst",
    iva: "IVA (spansk moms)",
  },
  fi: {
    materials: "Materiaalit",
    materials_handling: "Materiaalien hankinta",
    setup_cleanup: "Valmistelu ja siivous",
    labour: "Työ",
    ohp: "Yleiskulut ja kate",
    iva: "IVA (Espanjan alv)",
  },
  fr: {
    materials: "Matériaux",
    materials_handling: "Gestion des matériaux",
    setup_cleanup: "Préparation et nettoyage",
    labour: "Main-d'œuvre",
    ohp: "Frais généraux et bénéfice",
    iva: "IVA (TVA espagnole)",
  },
};
export const lineNames = (language: string) => NAMES[language as Language] ?? NAMES.es;
