"use client";

import { useState, useTransition } from "react";
import type { OwnerTexts } from "@/lib/owner-texts";
import { readAgain } from "./actions";

export function ReadAgain({ t, enquiryId, failed }: { t: OwnerTexts; enquiryId: string; failed: boolean }) {
  const [working, start] = useTransition();
  const [message, setMessage] = useState("");

  const run = () =>
    start(async () => {
      setMessage("");
      try {
        const result = await readAgain(enquiryId);
        if (!result.ok) setMessage(result.message);
      } catch {
        setMessage(t.errLost);
      }
    });

  return (
    <div className="rounded-lg bg-amber-100 px-4 py-3">
      <p>{failed ? t.partMissing : t.notTranslated}</p>
      <button
        type="button"
        disabled={working}
        onClick={run}
        className="min-h-12 font-semibold underline disabled:opacity-60"
      >
        {working ? t.readingNow : t.transcribeNow}
      </button>
      <p role="status" className="text-red-800">
        {message}
      </p>
    </div>
  );
}
