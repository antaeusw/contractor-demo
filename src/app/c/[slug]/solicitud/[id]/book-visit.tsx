"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type CSSProperties } from "react";
import type { Language } from "@/lib/contractor";
import { REQUEST_TEXTS, type ErrorText } from "@/lib/request-texts";
import { askForVisit } from "../actions";

export function BookVisit({
  slug,
  enquiryId,
  language,
  colours,
}: {
  slug: string;
  enquiryId: string;
  language: Language;
  colours: CSSProperties;
}) {
  const texts = REQUEST_TEXTS[language];
  const router = useRouter();
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<ErrorText>();
  const [working, start] = useTransition();

  const ask = (wish: "visit" | "video") =>
    start(async () => {
      setError(undefined);
      try {
        const result = await askForVisit(slug, enquiryId, wish);
        if (result.ok) router.refresh();
        else setError(result.error);
      } catch {
        setError("errGeneral");
      }
    });

  const style = "min-h-14 rounded-lg px-4 text-lg font-semibold disabled:opacity-60";
  return (
    <div className="flex flex-col gap-3">
      {choosing ? (
        <>
          <button type="button" disabled={working} onClick={() => ask("visit")} className={style} style={colours}>
            {texts.atHome}
          </button>
          <button type="button" disabled={working} onClick={() => ask("video")} className={style} style={colours}>
            {texts.byVideo}
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setChoosing(true)} className={style} style={colours}>
          {texts.bookVisit}
        </button>
      )}
      {error && (
        <p role="alert" className="text-red-700">
          {texts[error]}
        </p>
      )}
    </div>
  );
}
