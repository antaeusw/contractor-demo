"use client";

import { useState, type FormEvent } from "react";
import type { OwnerTexts } from "@/lib/owner-texts";
import { sendLink } from "./actions";

export function LoginForm({ t }: { t: OwnerTexts }) {
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string }>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email"));
    setSending(true);
    setResult(undefined);
    try {
      setResult(await sendLink(email));
    } catch {
      setResult({ ok: false, message: t.errLost });
    }
    setSending(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 font-medium">
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={200}
          className="w-full rounded-lg border border-neutral-400 px-3 py-3 text-base font-normal"
        />
      </label>
      <button
        disabled={sending}
        className="rounded-lg bg-neutral-900 px-4 py-4 font-semibold text-white disabled:opacity-60"
      >
        {sending ? t.sendingNow : t.sendLink}
      </button>
      <p role="status" className={result?.ok ? "text-green-800" : "text-red-700"}>
        {result?.message}
      </p>
    </form>
  );
}
