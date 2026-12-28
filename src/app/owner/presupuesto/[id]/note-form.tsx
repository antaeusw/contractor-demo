"use client";

import { useState, type ChangeEvent } from "react";
import { VoiceRecorder } from "@/app/c/[slug]/solicitud/voice-recorder";
import { MEDIA } from "@/lib/enquiry";
import type { OwnerTexts } from "@/lib/owner-texts";
import { toJpeg } from "@/lib/photo";
import type { RequestTexts } from "@/lib/request-texts";
import { sendFile } from "@/lib/upload-file";
import { changeFromNotes, draftFromNotes, readResult, saveNote, startNote } from "./actions";

// What the AI does once the note is saved.
const NEXT = { visit: draftFromNotes, call: changeFromNotes, done: readResult };

type File = { kind: "photo" | "voice"; blob: Blob; extension: string };

// A voice note, photos or text from the owner. The AI then writes the quote.
export function NoteForm({
  t,
  media,
  enquiryId,
  kind,
}: {
  t: OwnerTexts;
  media: RequestTexts; // recorder and photo labels, in the owner's language
  enquiryId: string;
  kind: keyof typeof NEXT;
}) {
  const [text, setText] = useState("");
  const [voice, setVoice] = useState<File & { url: string }>();
  const [photos, setPhotos] = useState<File[]>([]);
  const [step, setStep] = useState<"" | "saving" | "drafting">("");
  const [recording, setRecording] = useState(false);
  const [message, setMessage] = useState("");

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const chosen = [...(event.target.files ?? [])].slice(0, MEDIA.photo.max - photos.length);
    event.target.value = "";
    setMessage("");
    for (const file of chosen) {
      try {
        const blob = await toJpeg(file);
        setPhotos((current) => [...current, { kind: "photo", blob, extension: "jpg" }]);
      } catch {
        setMessage(media.errPhoto);
      }
    }
  }

  async function send() {
    const files: File[] = [...(voice ? [voice] : []), ...photos];
    if (!text.trim() && !voice) return t.errEmpty;
    const start = await startNote(enquiryId, files.map(({ kind, extension }) => ({ kind, extension })));
    if (!start.ok) return start.message;
    for (const [index, { blob }] of files.entries()) {
      const upload = () => sendFile("enquiry-media", start.data[index], blob);
      if (!(await upload()) && !(await upload())) return media.errUpload;
    }
    const saved = await saveNote(enquiryId, kind, text, start.data.map(({ path }) => path));
    if (!saved.ok) return saved.message;
    if (voice) URL.revokeObjectURL(voice.url);
    setText("");
    setVoice(undefined);
    setPhotos([]);
    setStep("drafting");
    const drafted = await NEXT[kind](enquiryId);
    return drafted.ok ? "" : drafted.message;
  }

  async function submit() {
    setMessage("");
    setStep("saving");
    try {
      setMessage(await send());
    } catch {
      setMessage(t.errLost);
    }
    setStep("");
  }

  return (
    <fieldset disabled={Boolean(step)} className="flex min-w-0 flex-col gap-3">
      <p className="text-neutral-600">{{ visit: t.visitNoteHint, call: t.callHint, done: t.doneHint }[kind]}</p>
      {voice ? (
        <div className="text-center">
          <audio src={voice.url} controls className="w-full" />
          <button type="button" onClick={() => setVoice(undefined)} className="min-h-12 px-3 text-red-700 underline">
            {media.remove}
          </button>
        </div>
      ) : (
        <VoiceRecorder
          t={media}
          disabled={Boolean(step)}
          onBusy={setRecording}
          onDone={(blob, extension) => {
            setMessage("");
            setVoice({ kind: "voice", blob, extension, url: URL.createObjectURL(blob) });
          }}
          onError={() => setMessage(media.errMic)}
        />
      )}
      <textarea
        aria-label={t.noteText}
        placeholder={t.noteText}
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={3}
        maxLength={4000}
        className="w-full rounded-lg border border-neutral-400 px-3 py-3 text-base"
      />
      {kind === "visit" && (
        <div className="flex items-center gap-3">
          <label className="flex min-h-12 flex-1 cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-neutral-400 px-4 font-medium focus-within:outline-2">
            {media.addPhotos} {photos.length > 0 && `(${photos.length})`}
            <input type="file" accept="image/*" multiple className="sr-only" onChange={addPhotos} />
          </label>
          {photos.length > 0 && (
            <button type="button" onClick={() => setPhotos([])} className="min-h-12 px-3 text-red-700 underline">
              {media.remove}
            </button>
          )}
        </div>
      )}
      <button
        type="button"
        disabled={Boolean(step) || recording}
        onClick={submit}
        className="min-h-14 rounded-lg bg-neutral-900 px-4 text-lg font-semibold text-white disabled:opacity-60"
      >
        {step === "drafting" && kind !== "done"
          ? t.drafting
          : step
            ? t.working
            : { visit: t.draftQuote, call: t.changeNote, done: t.readNote }[kind]}
      </button>
      <p role="status" className="text-red-700 empty:hidden">
        {message}
      </p>
    </fieldset>
  );
}
