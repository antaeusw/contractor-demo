"use client";

import { useState, useTransition } from "react";
import { lineNames, money } from "@/lib/money-texts";
import type { OwnerTexts } from "@/lib/owner-texts";
import { isOldPrice, sameText } from "@/lib/prices";
import { quoteSchema, quoteTotals, type QuoteContent } from "@/lib/quote-content";
import { quoteChanges } from "@/lib/quote-diff";
import { approveQuote, saveQuote } from "./actions";

export type BookItem = { name: string; unit: string; unit_price: number; price_date: string };
type Material = { key: string; description: string; quantity: string; unit: string; unitPrice: string; priceDate: string | null };
type NumberField =
  | "materialsHandlingPercent"
  | "setupHours"
  | "labourHours"
  | "hourlyRate"
  | "ohpPercent"
  | "ivaPercent"
  | "depositPercent";
const NUMBERS: NumberField[] = [
  "materialsHandlingPercent", "setupHours", "labourHours", "hourlyRate", "ohpPercent", "ivaPercent", "depositPercent",
];

const inputStyle = "w-full min-w-0 rounded-lg border border-neutral-400 bg-white px-3 py-3 text-base font-normal";
const labelStyle = "flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium";
// People also write decimals with a comma. An empty box is not zero.
const toNumber = (text: string) => (text.trim() ? Number(text.replace(",", ".")) : NaN);
const toLines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

export function QuoteEditor({
  t,
  language,
  quoteId,
  content,
  before,
  book,
}: {
  t: OwnerTexts;
  language: string;
  quoteId: string;
  content: QuoteContent;
  before: QuoteContent | null; // what the customer has now
  book: BookItem[];
}) {
  const [materials, setMaterials] = useState<Material[]>(() =>
    content.materials.map((item, index) => ({
      ...item,
      key: String(index),
      quantity: String(item.quantity),
      unitPrice: item.unitPrice === null ? "" : String(item.unitPrice),
    })),
  );
  const [numbers, setNumbers] = useState(
    () => Object.fromEntries(NUMBERS.map((key) => [key, String(content[key])])) as Record<NumberField, string>,
  );
  const [texts, setTexts] = useState({
    inclusions: content.inclusions.join("\n"),
    exclusions: content.exclusions.join("\n"),
    risks: content.risks.join("\n"),
    depositTerms: content.depositTerms,
    validUntil: content.validUntil,
  });
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [working, start] = useTransition();
  const names = lineNames(language);

  const parsed = quoteSchema.safeParse({
    ...Object.fromEntries(NUMBERS.map((key) => [key, toNumber(numbers[key])])),
    materials: materials.map(({ description, quantity, unit, unitPrice, priceDate }) => ({
      description,
      quantity: toNumber(quantity),
      unit,
      unitPrice: unitPrice.trim() ? toNumber(unitPrice) : null,
      priceDate,
    })),
    inclusions: toLines(texts.inclusions),
    exclusions: toLines(texts.exclusions),
    risks: toLines(texts.risks),
    depositTerms: texts.depositTerms,
    validUntil: texts.validUntil,
    remarks: content.remarks,
  });
  const changes = before && parsed.success ? quoteChanges(before, parsed.data, t, (value) => money(value, language)) : null;
  const totals = parsed.success ? quoteTotals(parsed.data) : null;

  const change = (key: string, values: Partial<Material>) =>
    setMaterials((current) => current.map((item) => (item.key === key ? { ...item, ...values } : item)));
  // Choosing a name from the price book fills in its unit, price and date.
  const rename = (key: string, description: string) => {
    const found = book.find(({ name }) => sameText(name, description));
    change(key, {
      description,
      ...(found && { unit: found.unit, unitPrice: String(found.unit_price), priceDate: found.price_date }),
    });
  };

  const run = (action: typeof saveQuote, done: string) =>
    start(async () => {
      if (!parsed.success) return setMessage({ text: t.errQuote, error: true });
      setMessage(undefined);
      try {
        const result = await action(quoteId, parsed.data);
        setMessage(result.ok ? { text: done } : { text: result.message, error: true });
      } catch {
        setMessage({ text: t.errLost, error: true });
      }
    });

  const number = (field: NumberField, label: string) => (
    <label className={labelStyle}>
      {label}
      <input
        inputMode="decimal"
        value={numbers[field]}
        onChange={(event) => setNumbers({ ...numbers, [field]: event.target.value })}
        className={inputStyle}
      />
    </label>
  );
  const list = (field: "inclusions" | "exclusions" | "risks", label: string) => (
    <label className={labelStyle}>
      {label}
      <textarea
        value={texts[field]}
        onChange={(event) => setTexts({ ...texts, [field]: event.target.value })}
        rows={Math.max(3, toLines(texts[field]).length + 1)}
        className={inputStyle}
      />
    </label>
  );

  return (
    <fieldset disabled={working} className="flex min-w-0 flex-col gap-4">
      {content.remarks && (
        <p className="rounded-lg bg-amber-50 px-4 py-3">
          <strong>{t.checkThis}:</strong> {content.remarks}
        </p>
      )}
      {changes && (
        <section className="rounded-lg border-2 border-amber-400 bg-amber-50 p-4">
          <h3 className="font-semibold">{t.changes}</h3>
          {changes.length === 0 && <p>{t.noChanges}</p>}
          <ul className="flex flex-col gap-2">
            {changes.map((item, index) => (
              <li key={index} className="break-words">
                <span className="font-medium">{item.label}</span>
                <br />
                {item.before === null ? `${t.added}: ` : <s className="text-neutral-600">{item.before}</s>}
                {item.before !== null && " → "}
                {item.after ?? t.removed}
              </li>
            ))}
          </ul>
        </section>
      )}
      <datalist id="price-book">
        {book.map(({ name }, index) => (
          <option key={index} value={name} />
        ))}
      </datalist>

      <h3 className="text-lg font-semibold">{names.materials}</h3>
      {materials.map((item) => (
        <div key={item.key} className="flex flex-col gap-2 rounded-lg border border-neutral-300 p-3">
          <input
            aria-label={t.material}
            placeholder={t.material}
            list="price-book"
            value={item.description}
            onChange={(event) => rename(item.key, event.target.value)}
            className={inputStyle}
          />
          <div className="flex gap-2">
            <label className={labelStyle}>
              {t.quantity}
              <input
                inputMode="decimal"
                value={item.quantity}
                onChange={(event) => change(item.key, { quantity: event.target.value })}
                className={inputStyle}
              />
            </label>
            <label className={labelStyle}>
              {t.unit}
              <input value={item.unit} onChange={(event) => change(item.key, { unit: event.target.value })} className={inputStyle} />
            </label>
            <label className={labelStyle}>
              {t.price}
              <input
                inputMode="decimal"
                value={item.unitPrice}
                onChange={(event) =>
                  change(item.key, { unitPrice: event.target.value, priceDate: new Date().toISOString().slice(0, 10) })
                }
                className={`${inputStyle} ${item.unitPrice.trim() ? "" : "border-red-700"}`}
              />
            </label>
          </div>
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className={item.priceDate && isOldPrice(item.priceDate) ? "text-red-700" : "text-neutral-600"}>
              {!item.unitPrice.trim()
                ? t.priceMissing
                : item.priceDate && `${isOldPrice(item.priceDate) ? t.oldPrice : t.priceOf} ${item.priceDate.split("-").reverse().join("/")}`}
            </span>
            <button
              type="button"
              onClick={() => setMaterials(materials.filter(({ key }) => key !== item.key))}
              className="min-h-12 px-2 text-red-700 underline"
            >
              {t.remove}
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          setMaterials([
            ...materials,
            { key: crypto.randomUUID(), description: "", quantity: "1", unit: "ud", unitPrice: "", priceDate: null },
          ])
        }
        className="min-h-12 rounded-lg border border-neutral-400 px-4 font-semibold"
      >
        + {t.material}
      </button>

      <div className="flex items-end gap-3">
        {number("setupHours", t.setupHours)}
        {number("labourHours", t.labourHours)}
      </div>
      <div className="flex items-end gap-3">
        {number("hourlyRate", t.hourlyRate)}
        {number("materialsHandlingPercent", t.handlingPercent)}
      </div>
      <div className="flex items-end gap-3">
        {number("ohpPercent", t.ohpPercent)}
        <label className={labelStyle}>
          IVA
          <select
            value={numbers.ivaPercent}
            onChange={(event) => setNumbers({ ...numbers, ivaPercent: event.target.value })}
            className={inputStyle}
          >
            <option value="21">21 %</option>
            <option value="10">10 %</option>
          </select>
        </label>
      </div>

      {totals ? (
        <dl>
          {totals.lines.map((line, index) => (
            <div key={index} className="flex flex-wrap justify-between gap-x-4 border-t border-neutral-200 py-2">
              <dt className="min-w-0 break-words">
                {line.line_type === "materials" ? line.description : names[line.line_type]}
              </dt>
              <dd className="ml-auto text-right tabular-nums">{money(line.cents / 100, language)}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 border-t-2 border-neutral-900 py-2 text-lg font-bold">
            <dt>{t.total}</dt>
            <dd className="tabular-nums">{money(totals.totalCents / 100, language)}</dd>
          </div>
        </dl>
      ) : (
        <p role="alert" className="text-red-700">
          {t.errQuote}
        </p>
      )}

      <p className="text-sm text-neutral-600">{t.onePerLine}</p>
      {list("inclusions", t.inclusions)}
      {list("exclusions", t.exclusions)}
      {list("risks", t.risks)}
      <div className="flex items-end gap-3">
        <label className={labelStyle}>
          {t.validUntil}
          <input
            type="date"
            value={texts.validUntil}
            onChange={(event) => setTexts({ ...texts, validUntil: event.target.value })}
            className={`${inputStyle} min-h-12`}
          />
        </label>
        {number("depositPercent", t.depositPercent)}
      </div>
      <label className={labelStyle}>
        {t.depositTerms}
        <textarea
          value={texts.depositTerms}
          onChange={(event) => setTexts({ ...texts, depositTerms: event.target.value })}
          rows={2}
          maxLength={1000}
          className={inputStyle}
        />
      </label>

      <button
        type="button"
        disabled={!parsed.success || working}
        onClick={() => run(approveQuote, t.quoteSent)}
        className="min-h-14 rounded-lg bg-neutral-900 px-4 text-lg font-semibold text-white disabled:opacity-60"
      >
        {working ? t.working : t.approve}
      </button>
      <button
        type="button"
        disabled={!parsed.success || working}
        onClick={() => run(saveQuote, t.saved)}
        className="min-h-12 rounded-lg border border-neutral-400 px-4 font-semibold disabled:opacity-60"
      >
        {t.saveDraft}
      </button>
      <p role="status" className={`min-h-6 ${message?.error ? "text-red-700" : "text-green-800"}`}>
        {message?.text}
      </p>
    </fieldset>
  );
}
