"use client";

import { useState } from "react";
import { VoiceRecorder } from "@/app/c/[slug]/solicitud/voice-recorder";
import type { OwnerTexts } from "@/lib/owner-texts";
import type { RequestTexts } from "@/lib/request-texts";
import { sendFile } from "@/lib/upload-file";
import { sendOwnerReply, startVoiceReply, writeOutVoice } from "./actions";

// The owner types or speaks in any language. Speech becomes text to check before sending.
export function ReplyBox({ t, media, enquiryId }: { t: OwnerTexts; media: RequestTexts; enquiryId: string }) {
  const [text, setText] = useState("");
  const [step, setStep] = useState<"" | "listening" | "sending">("");
  const [recording, setRecording] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();

  async function run(name: "listening" | "sending", work: () => Promise<string | undefined>) {
    setStep(name);
    setMessage(undefined);
    try {
      const problem = await work();
      if (problem) setMessage({ text: problem, error: true });
    } catch {
      setMessage({ text: t.errLost, error: true });
    }
    setStep("");
  }

  const listen = (audio: Blob, extension: string) =>
    run("listening", async () => {
      const start = await startVoiceReply(enquiryId, extension);
      if (!start.ok) return start.message;
      if (!(await sendFile("enquiry-media", start.data, audio))) return media.errUpload;
      const result = await writeOutVoice(enquiryId, start.data.path);
      if (!result.ok) return result.message;
      setText((current) => [current.trim(), result.data].filter(Boolean).join("\n"));
    });

  const send = () =>
    run("sending", async () => {
      if (!text.trim()) return t.errEmpty;
      const result = await sendOwnerReply(enquiryId, text);
      if (!result.ok) return result.message;
      setText("");
      setMessage({ text: t.replySent });
    });

  return (
    <fieldset disabled={Boolean(step)} className="flex min-w-0 flex-col gap-3">
      <label className="flex flex-col gap-1 font-medium">
        {t.reply}
        <span className="text-sm font-normal text-neutral-600">{t.editHint}</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={3}
          maxLength={4000}
          className="w-full rounded-lg border border-neutral-400 px-3 py-3 text-base font-normal"
        />
      </label>
      {step === "listening" ? (
        <p role="status">{t.listening}</p>
      ) : (
        <VoiceRecorder
          t={media}
          disabled={Boolean(step)}
          onBusy={setRecording}
          onDone={listen}
          onError={() => setMessage({ text: media.errMic, error: true })}
        />
      )}
      <button
        type="button"
        disabled={Boolean(step) || recording || !text.trim()}
        onClick={send}
        className="min-h-12 rounded-lg bg-neutral-900 px-4 font-semibold text-white disabled:opacity-60"
      >
        {step === "sending" ? t.working : t.send}
      </button>
      <p role="status" className={`empty:hidden ${message?.error ? "text-red-700" : "text-green-800"}`}>
        {message?.text}
      </p>
    </fieldset>
  );
}
