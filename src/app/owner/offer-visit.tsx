"use client";

import { useState, useTransition } from "react";
import type { OwnerTexts } from "@/lib/owner-texts";
import { showSlot, type Visit } from "@/lib/visit";
import { offerVisit } from "./visit-actions";

// Offer 2 or 3 times, or see what was offered or booked.
export function OfferVisit({
  t,
  language,
  enquiryId,
  wish,
  visit,
}: {
  t: OwnerTexts;
  language: string;
  enquiryId: string;
  wish: string | null;
  visit: Visit | null;
}) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState(visit?.kind ?? (wish === "video" ? "video" : "visit"));
  const [times, setTimes] = useState(["", "", ""]);
  const [message, setMessage] = useState("");
  const [working, start] = useTransition();

  const send = () =>
    start(async () => {
      setMessage("");
      try {
        const result = await offerVisit(enquiryId, kind, times.filter(Boolean));
        if (!result.ok) return setMessage(result.message);
        setOpen(false);
        setTimes(["", "", ""]);
      } catch {
        setMessage(t.errLost);
      }
    });

  const kindName = (value: string) => (value === "video" ? t.videoCall : t.homeVisit);
  return (
    <fieldset disabled={working} className="flex min-w-0 flex-col gap-3 rounded-lg border border-neutral-300 p-4">
      {visit?.status === "booked" && (
        <p>
          <strong>{t.visitBooked}</strong>: {kindName(visit.kind)}, {showSlot(visit.chosen!, language)}
        </p>
      )}
      {visit?.status === "offered" && (
        <div>
          <p className="font-medium">
            {t.timesOffered} ({kindName(visit.kind)})
          </p>
          <ul className="list-disc pl-5">
            {visit.slots.map((slot) => (
              <li key={slot}>{showSlot(slot, language)}</li>
            ))}
          </ul>
        </div>
      )}
      {!visit && wish && (
        <p className="font-medium">
          {t.customerWants}: {kindName(wish)}
        </p>
      )}

      {open ? (
        <>
          <label className="flex flex-col gap-1 font-medium">
            {t.visitKind}
            <select
              value={kind}
              onChange={(event) => setKind(event.target.value as Visit["kind"])}
              className="min-h-12 rounded-lg border border-neutral-400 bg-white px-3 text-base font-normal"
            >
              <option value="visit">{t.homeVisit}</option>
              <option value="video">{t.videoCall}</option>
            </select>
          </label>
          <p className="text-sm text-neutral-600">{t.timesHint}</p>
          {times.map((time, index) => (
            <input
              key={index}
              type="datetime-local"
              aria-label={`${t.time} ${index + 1}`}
              value={time}
              onChange={(event) => setTimes(times.map((old, place) => (place === index ? event.target.value : old)))}
              className="min-h-12 w-full min-w-0 rounded-lg border border-neutral-400 bg-white px-3 text-base"
            />
          ))}
          <button
            type="button"
            onClick={send}
            className="min-h-12 rounded-lg bg-neutral-900 px-4 font-semibold text-white disabled:opacity-60"
          >
            {working ? t.working : t.sendTimes}
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-12 rounded-lg border border-neutral-400 px-4 font-semibold"
        >
          {visit ? t.changeTimes : t.offerTimes}
        </button>
      )}
      <p role="status" className="text-red-700 empty:hidden">
        {message}
      </p>
    </fieldset>
  );
}
