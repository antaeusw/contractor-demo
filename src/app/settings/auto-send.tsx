"use client";

import { useState, useTransition } from "react";
import type { OwnerTexts } from "@/lib/owner-texts";
import { setAutoSend } from "./actions";

export function AutoSend({ t, services }: { t: OwnerTexts; services: { id: string; name: string; on: boolean }[] }) {
  const [on, setOn] = useState(() => new Set(services.filter((service) => service.on).map(({ id }) => id)));
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [working, start] = useTransition();

  const change = (id: string, next: boolean) =>
    start(async () => {
      setMessage(undefined);
      try {
        const result = await setAutoSend(id, next);
        if (!result.ok) return setMessage({ text: result.message, error: true });
        setOn((current) => {
          const copy = new Set(current);
          if (next) copy.add(id);
          else copy.delete(id);
          return copy;
        });
        setMessage({ text: t.saved });
      } catch {
        setMessage({ text: t.errLost, error: true });
      }
    });

  return (
    <fieldset disabled={working} className="mt-8 border-t border-neutral-300 pt-6">
      <legend className="sr-only">{t.autoSend}</legend>
      <h2 className="mb-1 font-medium">{t.autoSend}</h2>
      <p className="mb-2 text-sm text-neutral-600">{t.autoSendHint}</p>
      {services.map((service) => (
        <label key={service.id} className="flex min-h-12 items-center gap-3">
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={on.has(service.id)}
            onChange={(event) => change(service.id, event.target.checked)}
          />
          {service.name}
        </label>
      ))}
      <p role="status" className={`min-h-6 ${message?.error ? "text-red-700" : "text-green-800"}`}>
        {message?.text}
      </p>
    </fieldset>
  );
}
