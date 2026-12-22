// Shared price rules, used by the pages and checked again on the server.

// Net price in cents after the supplier's discount. Uses whole numbers so that
// halves always round up.
export function netCents(listPrice: number, discountPercent: number) {
  return Math.round(
    (Math.round(listPrice * 10_000) * Math.round((100 - discountPercent) * 100)) / 1_000_000,
  );
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}

// True when the price is more than 6 months old.
export function isOldPrice(priceDate: string, now = today()) {
  const [year, month, day] = now.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month - 6, 0)).getUTCDate();
  const limit = new Date(Date.UTC(year, month - 7, Math.min(day, lastDay)));
  return priceDate < limit.toISOString().slice(0, 10);
}

// A real YYYY-MM-DD date, no later than a year from now: price lists are often
// published before they start.
export function validPriceDate(date: string | null) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || !parsed.toISOString().startsWith(date)) return null;
  const tooLate = Date.now() + 366 * 24 * 60 * 60 * 1000;
  return date >= "2000-01-01" && parsed.getTime() < tooLate ? date : null;
}

export const showEuros = (value: number) =>
  value.toLocaleString("es-ES", { style: "currency", currency: "EUR" });
export const showPercent = (value: number) =>
  `${value.toLocaleString("es-ES", { maximumFractionDigits: 2 })} %`;
export const showDate = (date: string) => date.split("-").reverse().join("/");

export const sameText = (a: string, b: string) =>
  a.trim().toLocaleLowerCase("es") === b.trim().toLocaleLowerCase("es");
