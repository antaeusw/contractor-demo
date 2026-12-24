"use client";

import { useState, useTransition } from "react";
import type { OwnerTexts } from "@/lib/owner-texts";
import { discardDraft, sendDraft } from "./actions";

export function DraftCard({
  t,
  id,
  kind,
  text,
  customerText,
  customerLanguage,
}: {
  t: OwnerTexts;
  id: string;
  kind: "question" | "decline";
  text: string;
  customerText: string;
  customerLanguage: string;
}) {
  const [edited, setEdited] = useState<string | null>(null);
  const [referral, setReferral] = useState("");
  const [message, setMessage] = useState("");
  const [working, start] = useTransition();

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

  return (
    <fieldset disabled={working} className="flex min-w-0 flex-col gap-4">
      {edited === null ? (
        <div>
          <p className="break-words whitespace-pre-wrap">{text}</p>
          {customerText !== text && (
            <details>
              <summary className="flex min-h-12 cursor-pointer items-center text-sm underline">
                {customerLanguage.toUpperCase()}
              </summary>
              <p lang={customerLanguage} className="border-l-4 border-neutral-300 pl-3 break-words whitespace-pre-wrap">
                {customerText}
              </p>
            </details>
          )}
        </div>
      ) : (
        <label className="flex flex-col gap-1">
          <span className="text-sm text-neutral-600">{t.editHint}</span>
          <textarea
            value={edited}
            onChange={(event) => setEdited(event.target.value)}
            rows={6}
            maxLength={4000}
            className="w-full rounded-lg border border-neutral-400 px-3 py-3 text-base"
          />
        </label>
      )}
      {kind === "decline" && (
        <label className="flex flex-col gap-1 font-medium">
          {t.referral}
          <input
            value={referral}
            onChange={(event) => setReferral(event.target.value)}
            maxLength={1000}
            placeholder={t.referralHint}
            className="w-full rounded-lg border border-neutral-400 px-3 py-3 text-base font-normal"
          />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => run(() => sendDraft(id, edited === text ? null : edited, referral))}
          className="min-h-12 flex-1 rounded-lg bg-neutral-900 px-4 font-semibold text-white disabled:opacity-60"
        >
          {working ? t.working : kind === "decline" ? t.sendDecline : t.send}
        </button>
        {edited === null && (
          <button
            type="button"
            onClick={() => setEdited(text)}
            className="min-h-12 flex-1 rounded-lg border border-neutral-400 px-4 font-semibold disabled:opacity-60"
          >
            {t.edit}
          </button>
        )}
        <button
          type="button"
          onClick={() => run(() => discardDraft(id))}
          className="min-h-12 flex-1 rounded-lg border border-neutral-400 px-4 font-semibold disabled:opacity-60"
        >
          {kind === "decline" ? t.takeJob : t.discard}
        </button>
      </div>
      <p role="status" className="text-red-700">
        {message}
      </p>
    </fieldset>
  );
}
