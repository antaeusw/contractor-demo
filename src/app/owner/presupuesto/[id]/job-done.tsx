"use client";

import { useState, useTransition } from "react";
import type { OwnerTexts } from "@/lib/owner-texts";
import { confirmResult } from "./actions";

export type JobResult = { quoted_hours: number; actual_hours: number | null; extra_materials: string[]; confirmed_at: string | null };

// What the AI understood from the note, beside the quote. The owner corrects and confirms.
export function JobDone({ t, enquiryId, result, quoted }: { t: OwnerTexts; enquiryId: string; result: JobResult; quoted: string[] }) {
  const [hours, setHours] = useState(result.actual_hours === null ? "" : String(result.actual_hours));
  const [materials, setMaterials] = useState(result.extra_materials.join("\n"));
  const [message, setMessage] = useState("");
  const [working, start] = useTransition();
  const done = result.confirmed_at !== null;

  const confirm = () =>
    start(async () => {
      setMessage("");
      const value = hours.trim() ? Number(hours.replace(",", ".")) : NaN;
      if (!(value >= 0)) return setMessage(t.errHours);
      try {
        const answer = await confirmResult(enquiryId, value, materials.split("\n"));
        if (!answer.ok) setMessage(answer.message);
      } catch {
        setMessage(t.errLost);
      }
    });

  const inputStyle = "w-full rounded-lg border border-neutral-400 px-3 py-3 text-base font-normal disabled:bg-neutral-100";
  return (
    <fieldset disabled={working || done} className="flex min-w-0 flex-col gap-3">
      <p>
        {t.quotedHours}: <strong>{result.quoted_hours} h</strong>
      </p>
      <label className="flex flex-col gap-1 font-medium">
        {t.actualHours}
        <input inputMode="decimal" value={hours} onChange={(event) => setHours(event.target.value)} className={inputStyle} />
      </label>
      <p className="break-words">
        {t.quotedMaterials}: {quoted.join(", ") || "–"}
      </p>
      <label className="flex flex-col gap-1 font-medium">
        {t.extraMaterials}
        <textarea value={materials} onChange={(event) => setMaterials(event.target.value)} rows={3} className={inputStyle} />
      </label>
      {done ? (
        <p className="font-semibold text-green-800">{t.confirmed}</p>
      ) : (
        <button
          type="button"
          onClick={confirm}
          className="min-h-12 rounded-lg bg-neutral-900 px-4 font-semibold text-white disabled:opacity-60"
        >
          {working ? t.working : t.confirm}
        </button>
      )}
      <p role="status" className="text-red-700 empty:hidden">
        {message}
      </p>
    </fieldset>
  );
}
