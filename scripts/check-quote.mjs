// Checks the 3-socket test quote from CLAUDE.md. Run with: npm run check:quote
import { buildQuote } from "../src/lib/quote.ts";

const EXPECTED_CENTS = 32171;
const euros = (cents) => (cents / 100).toFixed(2).padStart(8) + " EUR";

const { lines, totalCents } = buildQuote({
  materials: [
    { description: "Materials for 3 sockets", quantity: 1, unitPrice: 48, priceDate: "2026-12-01" },
  ],
  materialsHandlingPercent: 15,
  setupHours: 1,
  labourHours: 2.5,
  hourlyRate: 45,
  ohpPercent: 25,
  ivaPercent: 21,
});

for (const line of lines) {
  console.log(line.description.padEnd(34) + euros(line.cents));
}
console.log("TOTAL".padEnd(34) + euros(totalCents));

if (lines[0].price_date !== "2026-12-01" || lines.slice(1).some((line) => line.price_date)) {
  console.error("WRONG: only the material line should keep the price date.");
  process.exitCode = 1;
}

if (totalCents === EXPECTED_CENTS) {
  console.log("OK: the total is correct.");
} else {
  console.error(`WRONG: expected ${euros(EXPECTED_CENTS).trim()}.`);
  process.exitCode = 1;
}
