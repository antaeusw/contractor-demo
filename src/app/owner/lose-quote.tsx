"use client";

import { useState, useTransition } from "react";
import type { OwnerTexts } from "@/lib/owner-texts";
import { loseQuote } from "./quote-actions";

// One tap on the reason closes the request.
export function LoseQuote({ t, quoteId, open }: { t: OwnerTexts; quoteId: string; open: boolean }) {
  const [message, setMessage] = useState("");
  const [working, start] = useTransition();
  const run = (reason: string) =>
    start(async () => {
      setMessage("");
      try {
        const result = await loseQuote(quoteId, reason);
        if (!result.ok) setMessage(result.message);
      } catch {
        setMessage(t.errLost);
      }
    });
  return (
    <details open={open} className="rounded-lg border border-neutral-300 p-4">
      <summary className="cursor-pointer font-medium">{t.lostQuote}</summary>
      <p className="my-2">{t.lostWhy}</p>
      <div className="flex flex-col gap-2">
        {[
          ["price", t.lostPrice],
          ["timing", t.lostTiming],
          ["other_company", t.lostOtherCompany],
          ["other", t.lostOther],
        ].map(([reason, label]) => (
          <button
            key={reason}
            type="button"
            disabled={working}
            onClick={() => run(reason)}
            className="min-h-12 rounded-lg border border-neutral-400 px-4 font-semibold disabled:opacity-60"
          >
            {label}
          </button>
        ))}
      </div>
      <p role="status" className="text-red-700 empty:hidden">
        {message}
      </p>
    </details>
  );
}
