"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition, type CSSProperties } from "react";
import type { Language } from "@/lib/contractor";
import { REQUEST_TEXTS, type ErrorText } from "@/lib/request-texts";
import { setMarkup } from "../actions";

const never = () => () => {};

export function MarkupForm({
  slug,
  quoteKey,
  clientKey,
  language,
  colours,
  percent,
  approver,
}: {
  slug: string;
  quoteKey: string;
  clientKey: string | null; // null until the fee is saved
  language: Language;
  colours: CSSProperties;
  percent: number | null;
  approver: string | null;
}) {
  const t = REQUEST_TEXTS[language];
  const router = useRouter();
  const origin = useSyncExternalStore(never, () => window.location.origin, () => "");
  const [value, setValue] = useState(percent === null ? "" : String(percent));
  const [name, setName] = useState(approver ?? "");
  const [error, setError] = useState<ErrorText>();
  const [working, start] = useTransition();
  const link = clientKey && `${origin}/c/${slug}/presupuesto/${clientKey}`;

  const save = () =>
    start(async () => {
      setError(undefined);
      const fee = value.trim() ? Number(value.replace(",", ".")) : NaN;
      if (!(fee >= 0 && fee <= 100)) return setError("errMarkup");
      try {
        const result = await setMarkup(slug, quoteKey, fee, name);
        if (result.ok) router.refresh();
        else setError(result.error);
      } catch {
        setError("errGeneral");
      }
    });

  const inputStyle = "w-full rounded-lg border border-neutral-400 bg-white px-3 py-3 text-base font-normal";
  return (
    <fieldset disabled={working} className="flex min-w-0 flex-col gap-3 rounded-2xl border-2 border-neutral-300 p-4">
      <legend className="px-1 text-lg font-bold">{t.forYourClient}</legend>
      <p className="text-sm text-neutral-700">{t.markupHint}</p>
      <label className="flex flex-col gap-1 font-medium">
        {t.markupPercent}
        <input inputMode="decimal" value={value} onChange={(event) => setValue(event.target.value)} className={inputStyle} />
      </label>
      <label className="flex flex-col gap-1 font-medium">
        {t.secondApprover}
        <input value={name} maxLength={200} onChange={(event) => setName(event.target.value)} className={inputStyle} />
      </label>
      <button
        type="button"
        onClick={save}
        className="min-h-12 rounded-lg px-4 font-semibold disabled:opacity-60"
        style={colours}
      >
        {working ? t.saving : t.saveMarkup}
      </button>
      {link && (
        <p className="break-all">
          {t.clientLink}:{" "}
          <a href={link} target="_blank" className="underline">
            {link}
          </a>
        </p>
      )}
      {error && (
        <p role="alert" className="text-red-700">
          {t[error]}
        </p>
      )}
    </fieldset>
  );
}
