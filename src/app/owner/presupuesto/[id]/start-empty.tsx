"use client";

import { useState, useTransition } from "react";
import type { OwnerTexts } from "@/lib/owner-texts";
import { draftFromNotes, startEmpty } from "./actions";

// Start without the AI, or let it try again with the notes already saved.
export function StartEmpty({ t, enquiryId, hasNotes }: { t: OwnerTexts; enquiryId: string; hasNotes: boolean }) {
  const [message, setMessage] = useState("");
  const [working, start] = useTransition();
  const run = (action: typeof startEmpty) =>
    start(async () => {
      setMessage("");
      try {
        const result = await action(enquiryId);
        if (!result.ok) setMessage(result.message);
      } catch {
        setMessage(t.errLost);
      }
    });
  const style = "min-h-12 rounded-lg border border-neutral-400 px-4 font-semibold disabled:opacity-60";
  return (
    <div className="mt-3 flex flex-col gap-2">
      {hasNotes && (
        <button type="button" disabled={working} onClick={() => run(draftFromNotes)} className={style}>
          {working ? t.drafting : t.draftAgain}
        </button>
      )}
      <button type="button" disabled={working} onClick={() => run(startEmpty)} className={style}>
        {t.startEmpty}
      </button>
      <p role="status" className="text-red-700 empty:hidden">
        {message}
      </p>
    </div>
  );
}
