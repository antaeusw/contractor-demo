"use client";

import { useState, useTransition } from "react";
import { readAgain } from "./actions";

export function ReadAgain({ enquiryId, failed }: { enquiryId: string; failed: boolean }) {
  const [working, start] = useTransition();
  const [message, setMessage] = useState("");

  const run = () =>
    start(async () => {
      setMessage("");
      try {
        const result = await readAgain(enquiryId);
        if (!result.ok) setMessage(result.message);
      } catch {
        setMessage("Se ha perdido la conexión. Inténtalo de nuevo.");
      }
    });

  return (
    <div className="rounded-lg bg-amber-100 px-4 py-3">
      <p>{failed ? "Falta parte de la transcripción o la traducción." : "Todavía no se ha traducido."}</p>
      <button
        type="button"
        disabled={working}
        onClick={run}
        className="min-h-12 font-semibold underline disabled:opacity-60"
      >
        {working ? "Leyendo..." : "Transcribir y traducir"}
      </button>
      <p role="status" className="text-red-800">
        {message}
      </p>
    </div>
  );
}
