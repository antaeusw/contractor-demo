"use client";

import { useState, useTransition } from "react";
import type { OwnerTexts } from "@/lib/owner-texts";
import { decide } from "./actions";

export function DecideButtons({ t, serviceId, after }: { t: OwnerTexts; serviceId: string; after: number }) {
  const [message, setMessage] = useState("");
  const [working, start] = useTransition();
  const run = (approve: boolean) =>
    start(async () => {
      setMessage("");
      try {
        const result = await decide(serviceId, after, approve);
        if (!result.ok) setMessage(result.message);
      } catch {
        setMessage(t.errLost);
      }
    });
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <button
        type="button"
        disabled={working}
        onClick={() => run(true)}
        className="min-h-12 flex-1 rounded-lg bg-neutral-900 px-4 font-semibold text-white disabled:opacity-60"
      >
        {working ? t.working : t.changeIt}
      </button>
      <button
        type="button"
        disabled={working}
        onClick={() => run(false)}
        className="min-h-12 flex-1 rounded-lg border border-neutral-400 px-4 font-semibold disabled:opacity-60"
      >
        {t.keepIt}
      </button>
      <p role="status" className="w-full text-red-700 empty:hidden">
        {message}
      </p>
    </div>
  );
}
