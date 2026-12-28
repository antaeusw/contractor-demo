import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { textOn, type Contractor } from "./contractor";
import type { CustomerQuote } from "./customer-quote";
import { depositText, lineDetail, money, showDay, showMoment } from "./money-texts";
import { REQUEST_TEXTS } from "./request-texts";

const WIDTH = 595;
const HEIGHT = 842; // A4
const MARGIN = 50;
const RIGHT = WIDTH - MARGIN;

const colour = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
  return rgb(r, g, b);
};

// The quote page as an A4 file, in the contractor's brand and the customer's language.
export async function quotePdf(contractor: Contractor, quote: CustomerQuote) {
  const { language } = quote;
  const t = REQUEST_TEXTS[language];
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${t.quote} - ${contractor.name}`);
  pdf.setAuthor(contractor.name);
  pdf.setCreator(contractor.name);
  pdf.setProducer(contractor.name);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const known = new Set(regular.getCharacterSet());
  const grey = rgb(0.35, 0.35, 0.35);

  // The built-in fonts cover western European letters. Anything else becomes "?".
  const clean = (text: string) =>
    [...text.normalize("NFC").replace(/[\u00a0\u2007\u2009\u202f]/g, " ").replaceAll("\u2212", "-")]
      .map((letter) => (known.has(letter.codePointAt(0)!) ? letter : "?"))
      .join("");
  const wrap = (text: string, font: PDFFont, size: number, width: number) => {
    const rows: string[] = [];
    for (const paragraph of text.split(/\r?\n/)) {
      let row = "";
      for (const word of clean(paragraph).split(/\s+/).filter(Boolean)) {
        let rest = word;
        const longer = row ? `${row} ${rest}` : rest;
        if (font.widthOfTextAtSize(longer, size) <= width) {
          row = longer;
          continue;
        }
        if (row) rows.push(row);
        // A single word wider than the page is cut.
        while (font.widthOfTextAtSize(rest, size) > width) {
          let end = rest.length;
          while (font.widthOfTextAtSize(rest.slice(0, end), size) > width) end--;
          rows.push(rest.slice(0, end));
          rest = rest.slice(end);
        }
        row = rest;
      }
      rows.push(row);
    }
    return rows;
  };

  let page = pdf.addPage([WIDTH, HEIGHT]);
  let y = HEIGHT - 80;
  const room = (needed: number) => {
    if (y - needed >= MARGIN) return;
    page = pdf.addPage([WIDTH, HEIGHT]);
    y = HEIGHT - MARGIN;
  };
  const write = (text: string, { font = regular, size = 10, width = RIGHT - MARGIN, x = MARGIN, color = rgb(0, 0, 0) } = {}) => {
    for (const row of wrap(text, font, size, width)) {
      room(size * 1.4);
      y -= size * 1.4;
      page.drawText(row, { x, y, size, font, color });
    }
  };

  // Brand bar
  page.drawRectangle({ x: 0, y: HEIGHT - 70, width: WIDTH, height: 70, color: colour(contractor.primary_colour) });
  let nameAt = MARGIN;
  if (contractor.logo_url) {
    try {
      const file = await fetch(contractor.logo_url, { signal: AbortSignal.timeout(5_000) });
      if (!file.ok) throw new Error(`Logo: ${file.status}`);
      const logo = await pdf.embedPng(await file.arrayBuffer());
      const { width, height } = logo.scaleToFit(44, 44);
      page.drawRectangle({ x: MARGIN, y: HEIGHT - 60, width: 50, height: 50, color: rgb(1, 1, 1) });
      page.drawImage(logo, {
        x: MARGIN + (50 - width) / 2,
        y: HEIGHT - 60 + (50 - height) / 2,
        width,
        height,
      });
      nameAt += 64;
    } catch (error) {
      console.error("PDF without the logo:", error);
    }
  }
  page.drawText(wrap(contractor.name, bold, 16, RIGHT - nameAt)[0], {
    x: nameAt,
    y: HEIGHT - 41,
    size: 16,
    font: bold,
    color: colour(textOn(contractor.primary_colour)),
  });

  write(t.quote, { font: bold, size: 18 });
  if (quote.title) write(quote.title, { size: 12 });
  write(`${showDay(quote.sent_at!.slice(0, 10), language)} · ${t.versionNumber.replace("{n}", String(quote.version))}`, { color: grey });
  write(t.notInvoice, { size: 8, color: grey });
  if (quote.status === "superseded") write(t.quoteReplaced, { font: bold });
  if (quote.expired) write(t.quoteExpired, { font: bold });
  y -= 10;

  const amountRow = (label: string, cents: number, font: PDFFont, size: number) => {
    const rows = wrap(label, font, size, 370);
    room(rows.length * size * 1.4 + 20);
    const text = clean(money(cents / 100, language));
    page.drawText(text, { x: RIGHT - font.widthOfTextAtSize(text, size), y: y - size * 1.4, size, font });
    write(label, { font, size, width: 370 });
  };
  const rule = (thickness: number) => {
    y -= 5;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: RIGHT, y }, thickness, color: rgb(0.7, 0.7, 0.7) });
  };
  for (const line of quote.lines) {
    amountRow(line.description, line.cents, regular, 10);
    const small = [lineDetail(line, language), line.priceDate && `${t.priceDate} ${showDay(line.priceDate, language)}`];
    const detail = small.filter(Boolean).join(" · ");
    if (detail) write(detail, { size: 8, color: grey });
    rule(0.5);
  }
  amountRow(t.total, quote.totalCents, bold, 13);
  rule(1);

  const section = (title: string, items: string[]) => {
    if (!items.length) return;
    y -= 10;
    room(40);
    write(title, { font: bold, size: 11 });
    for (const item of items) write(`• ${item}`, { width: RIGHT - MARGIN - 8, x: MARGIN + 8 });
  };
  section(t.included, quote.inclusions);
  section(t.notIncluded, quote.exclusions);
  section(t.risks, quote.risks);
  y -= 10;
  room(40);
  write(t.deposit, { font: bold, size: 11 });
  write(depositText(quote, t.noDeposit, language));
  if (quote.valid_until) {
    y -= 10;
    write(`${t.validUntil} ${showDay(quote.valid_until, language)}`, { font: bold });
  }
  if (quote.accepted_at) {
    y -= 10;
    write(
      t.acceptedBy.replace("{name}", () => quote.accepted_by!).replace("{time}", showMoment(quote.accepted_at, language)),
      { font: bold },
    );
  }
  return pdf.save();
}
