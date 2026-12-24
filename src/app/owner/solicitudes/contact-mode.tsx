"use client";

import { useState, useTransition } from "react";
import type { OwnerTexts } from "@/lib/owner-texts";
import { setContactMode } from "../revisar/actions";

export function ContactMode({ t, customerId, mode }: { t: OwnerTexts; customerId: string; mode: string }) {
  const [value, setValue] = useState(mode);
  const [message, setMessage] = useState("");
  const [working, start] = useTransition();

  const change = (next: string) =>
    start(async () => {
      setMessage("");
      try {
        const result = await setContactMode(customerId, next);
        if (result.ok) setValue(next);
        else setMessage(result.message);
      } catch {
        setMessage(t.errLost);
      }
    });

  return (
    <label className="flex flex-col gap-1 font-medium">
      {t.contactMode}
      <select
        value={value}
        disabled={working}
        onChange={(event) => change(event.target.value)}
        className="min-h-12 rounded-lg border border-neutral-400 bg-white px-3 text-base font-normal"
      >
        <option value="ai_assists">{t.aiAssists}</option>
        <option value="owner_only">{t.ownerOnly}</option>
      </select>
      <span role="status" className="text-sm font-normal text-red-700">
        {message}
      </span>
    </label>
  );
}
