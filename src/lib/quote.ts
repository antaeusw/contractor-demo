// Builds the open-book quote lines in the order customers see them.
// Sums are done in whole cents, because decimals like 53.175 are not exact in
// JavaScript and could round the wrong way.

export type QuoteLine = {
  line_type:
    | "materials"
    | "materials_handling"
    | "setup_cleanup"
    | "labour"
    | "ohp"
    | "iva";
  description: string;
  cents: number;
  price_date?: string; // materials only: when the price was valid, YYYY-MM-DD
};

export type QuoteInput = {
  materials: { description: string; quantity: number; unitPrice: number; priceDate?: string }[];
  materialsHandlingPercent: number;
  setupHours: number;
  labourHours: number;
  hourlyRate: number;
  ohpPercent: number;
  ivaPercent: 21 | 10;
};

// Quantities and hours keep 4 decimals, prices and percentages keep 2.
const multiply = (quantity: number, price: number) =>
  Math.round((Math.round(quantity * 10_000) * Math.round(price * 100)) / 10_000);

const percentOf = (cents: number, percent: number) =>
  Math.round((cents * Math.round(percent * 100)) / 10_000);

const sum = (lines: QuoteLine[]) =>
  lines.reduce((total, line) => total + line.cents, 0);

export function buildQuote(input: QuoteInput) {
  const lines: QuoteLine[] = input.materials.map((item) => ({
    line_type: "materials",
    description: item.description,
    cents: multiply(item.quantity, item.unitPrice),
    price_date: item.priceDate,
  }));

  lines.push({
    line_type: "materials_handling",
    description: `Materials handling ${input.materialsHandlingPercent}%`,
    cents: percentOf(sum(lines), input.materialsHandlingPercent),
  });
  lines.push({
    line_type: "setup_cleanup",
    description: `Setup and clean-up ${input.setupHours} h x ${input.hourlyRate} EUR`,
    cents: multiply(input.setupHours, input.hourlyRate),
  });
  lines.push({
    line_type: "labour",
    description: `Labour ${input.labourHours} h x ${input.hourlyRate} EUR`,
    cents: multiply(input.labourHours, input.hourlyRate),
  });
  // OH&P applies to everything above it, and IVA to everything including OH&P.
  lines.push({
    line_type: "ohp",
    description: `OH&P ${input.ohpPercent}%`,
    cents: percentOf(sum(lines), input.ohpPercent),
  });
  lines.push({
    line_type: "iva",
    description: `IVA ${input.ivaPercent}%`,
    cents: percentOf(sum(lines), input.ivaPercent),
  });

  return { lines, totalCents: sum(lines) };
}
