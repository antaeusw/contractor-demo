"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type CSSProperties } from "react";
import type { Language } from "@/lib/contractor";
import { REQUEST_TEXTS, type ErrorText } from "@/lib/request-texts";
import { acceptQuote } from "../actions";

export function AcceptForm({
  slug,
  quoteKey,
  language,
  colours,
  name,
}: {
  slug: string;
  quoteKey: string;
  language: Language;
  colours: CSSProperties;
  name: string;
}) {
  const t = REQUEST_TEXTS[language];
  const router = useRouter();
  const [value, setValue] = useState(name);
  const [error, setError] = useState<ErrorText>();
  const [working, start] = useTransition();

  const accept = () =>
    start(async () => {
      if (!value.trim()) return setError("errName");
      setError(undefined);
      try {
        const result = await acceptQuote(slug, quoteKey, value);
        if (!result.ok) setError(result.error);
        router.refresh();
      } catch {
        setError("errGeneral");
      }
    });

  return (
    <fieldset disabled={working} className="flex min-w-0 flex-col gap-3">
      <label className="flex flex-col gap-1 font-medium">
        {t.acceptName}
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          autoComplete="name"
          maxLength={200}
          className="w-full rounded-lg border border-neutral-400 bg-white px-3 py-3 text-base font-normal"
        />
      </label>
      <button
        type="button"
        onClick={accept}
        className="min-h-14 rounded-lg px-4 text-lg font-semibold disabled:opacity-60"
        style={colours}
      >
        {working ? t.saving : t.accept}
      </button>
      {error && (
        <p role="alert" className="text-red-700">
          {t[error]}
        </p>
      )}
    </fieldset>
  );
}
