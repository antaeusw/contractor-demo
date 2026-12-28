"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type CSSProperties } from "react";
import type { Language } from "@/lib/contractor";
import { REQUEST_TEXTS, type ErrorText } from "@/lib/request-texts";
import { showSlot, type Visit } from "@/lib/visit";
import { pickVisit } from "../actions";

export function VisitView({
  slug,
  enquiryId,
  language,
  colours,
  visit,
  slots,
}: {
  slug: string;
  enquiryId: string;
  language: Language;
  colours: CSSProperties;
  visit: Visit;
  slots: string[]; // the offered times that are still to come
}) {
  const texts = REQUEST_TEXTS[language];
  const router = useRouter();
  const [slot, setSlot] = useState("");
  const [error, setError] = useState<ErrorText>();
  const [working, start] = useTransition();
  const kind = visit.kind === "video" ? texts.byVideo : texts.atHome;

  const book = () =>
    start(async () => {
      setError(undefined);
      try {
        const result = await pickVisit(slug, enquiryId, visit.id, slot);
        if (!result.ok) setError(result.error);
        router.refresh();
      } catch {
        setError("errGeneral");
      }
    });

  return (
    <section className="mt-6 rounded-2xl border-2 border-neutral-300 p-4">
      {visit.status === "booked" ? (
        <>
          <h2 className="text-xl font-bold">{texts.booked}</h2>
          <p className="mt-2">{kind}</p>
          <p className="text-lg font-semibold">{showSlot(visit.chosen!, language)}</p>
          <p className="text-sm text-neutral-700">{texts.spanishTime}</p>
        </>
      ) : (
        <fieldset disabled={working} className="flex min-w-0 flex-col gap-3">
          <legend className="mb-2 text-xl font-bold">
            {texts.chooseTime}: {kind}
          </legend>
          {slots.map((time) => (
            <label
              key={time}
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-neutral-400 px-4 py-2"
            >
              <input type="radio" name="slot" className="h-5 w-5" checked={slot === time} onChange={() => setSlot(time)} />
              {showSlot(time, language)}
            </label>
          ))}
          <p className="text-sm text-neutral-700">
            {texts.spanishTime} {texts.noTimeFits}
          </p>
          <button
            type="button"
            disabled={!slot || working}
            onClick={book}
            className="min-h-14 rounded-lg px-4 text-lg font-semibold disabled:opacity-60"
            style={colours}
          >
            {texts.bookTime}
          </button>
        </fieldset>
      )}
      {error && (
        <p role="alert" className="mt-3 text-red-700">
          {texts[error]}
        </p>
      )}
    </section>
  );
}
