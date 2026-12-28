"use client";

import { useState, useTransition } from "react";
import { buildEstimate, estimateSchema, type Breakdown, type EstimateNumbers } from "@/lib/estimate";
import { lineNames, moneyRange } from "@/lib/money-texts";
import type { OwnerTexts } from "@/lib/owner-texts";
import { approveEstimate, rejectEstimate } from "./actions";

type Field = Exclude<keyof EstimateNumbers, "ivaPercent">;
const inputStyle = "w-full min-w-0 rounded-lg border border-neutral-400 px-3 py-3 text-base font-normal";
const plain = "min-h-12 flex-1 rounded-lg border border-neutral-400 px-4 font-semibold disabled:opacity-60";
const strong = "min-h-12 flex-1 rounded-lg bg-neutral-900 px-4 font-semibold text-white disabled:opacity-60";

export function EstimateCard({
  t,
  language,
  id,
  breakdown,
}: {
  t: OwnerTexts;
  language: string;
  id: string;
  breakdown: Breakdown;
}) {
  const [values, setValues] = useState(
    () => Object.fromEntries(Object.entries(breakdown.numbers).map(([key, value]) => [key, String(value)])) as Record<Field | "ivaPercent", string>,
  );
  const [notes, setNotes] = useState(breakdown.ownerNotes);
  const [mode, setMode] = useState<"view" | "edit" | "reject">("view");
  const [referral, setReferral] = useState("");
  const [message, setMessage] = useState("");
  const [working, start] = useTransition();

  // People also write decimals with a comma. An empty box is not zero.
  const parsed = estimateSchema.safeParse(
    Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, value.trim() ? Number(value.replace(",", ".")) : NaN]),
    ),
  );
  const estimate = parsed.success ? buildEstimate(parsed.data) : null;
  const names = lineNames(language);

  const run = (action: () => Promise<{ ok: true } | { ok: false; message: string }>) =>
    start(async () => {
      setMessage("");
      try {
        const result = await action();
        if (!result.ok) setMessage(result.message);
      } catch {
        setMessage(t.errLost);
      }
    });

  const box = (field: Field, label: string) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-medium">
      {label}
      <input
        inputMode="decimal"
        value={values[field]}
        onChange={(event) => setValues({ ...values, [field]: event.target.value })}
        className={inputStyle}
      />
    </label>
  );

  return (
    <fieldset disabled={working} className="flex min-w-0 flex-col gap-4">
      {mode === "edit" && (
        <>
          <div className="flex gap-3">
            {box("materialsLow", `${t.materialsCost} · ${t.low}`)}
            {box("materialsHigh", `${t.materialsCost} · ${t.high}`)}
          </div>
          <div className="flex gap-3">
            {box("labourLow", `${t.labourHours} · ${t.low}`)}
            {box("labourHigh", `${t.labourHours} · ${t.high}`)}
          </div>
          <div className="flex items-end gap-3">
            {box("setupHours", t.setupHours)}
            {box("hourlyRate", t.hourlyRate)}
          </div>
          <div className="flex items-end gap-3">
            {box("materialsHandlingPercent", t.handlingPercent)}
            {box("ohpPercent", t.ohpPercent)}
          </div>
          <label className="flex flex-col gap-1 text-sm font-medium">
            IVA
            <select
              value={values.ivaPercent}
              onChange={(event) => setValues({ ...values, ivaPercent: event.target.value })}
              className={`${inputStyle} bg-white`}
            >
              <option value="21">21 %</option>
              <option value="10">10 %</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t.customerNotes}
            <span className="font-normal text-neutral-600">{t.editHint}</span>
            <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={5} maxLength={4000} className={inputStyle} />
          </label>
        </>
      )}

      {estimate ? (
        <dl>
          {estimate.rows.map((row) => (
            <div key={row.type} className="flex flex-wrap justify-between gap-x-4 border-t border-neutral-200 py-2">
              <dt>{names[row.type]}</dt>
              <dd className="ml-auto text-right tabular-nums">{moneyRange(row.low, row.high, language)}</dd>
            </div>
          ))}
          <div className="flex flex-wrap justify-between gap-x-4 border-t-2 border-neutral-900 py-2 font-bold">
            <dt>{t.total}</dt>
            <dd className="ml-auto text-right tabular-nums">{moneyRange(estimate.low, estimate.high, language)}</dd>
          </div>
        </dl>
      ) : (
        <p role="alert" className="text-red-700">
          {t.errNumbers}
        </p>
      )}
      {mode !== "edit" && notes && <p className="break-words whitespace-pre-wrap">{notes}</p>}

      {mode === "reject" && (
        <label className="flex flex-col gap-1 font-medium">
          {t.referral}
          <input
            value={referral}
            onChange={(event) => setReferral(event.target.value)}
            maxLength={1000}
            placeholder={t.referralHint}
            className={inputStyle}
          />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        {mode === "reject" ? (
          <>
            <button type="button" onClick={() => run(() => rejectEstimate(id, referral))} className={strong}>
              {working ? t.working : t.rejectConfirm}
            </button>
            <button type="button" onClick={() => setMode("view")} className={plain}>
              {t.cancel}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={!parsed.success || working}
              onClick={() => parsed.success && run(() => approveEstimate(id, parsed.data, notes))}
              className={strong}
            >
              {working ? t.working : t.approve}
            </button>
            {mode === "view" && (
              <button type="button" onClick={() => setMode("edit")} className={plain}>
                {t.edit}
              </button>
            )}
            <button type="button" onClick={() => setMode("reject")} className={plain}>
              {t.reject}
            </button>
          </>
        )}
      </div>
      <p role="status" className="text-red-700">
        {message}
      </p>
    </fieldset>
  );
}
