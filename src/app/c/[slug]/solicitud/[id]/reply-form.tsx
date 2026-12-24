"use client";

import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type CSSProperties, type FormEvent } from "react";
import type { Language } from "@/lib/contractor";
import { MEDIA, type MediaKind } from "@/lib/enquiry";
import { toJpeg } from "@/lib/photo";
import { REQUEST_TEXTS, type ErrorText } from "@/lib/request-texts";
import { sendFile } from "@/lib/upload-file";
import { sendReply, startReply } from "../actions";
import { VoiceRecorder } from "../voice-recorder";

type Item = { key: string; kind: MediaKind; blob: Blob; extension: string; preview: string };

export function ReplyForm({
  slug,
  enquiryId,
  language,
  colours,
  open,
}: {
  slug: string;
  enquiryId: string;
  language: Language;
  colours: CSSProperties;
  open: boolean; // a question is waiting: show the form straight away
}) {
  const texts = REQUEST_TEXTS[language];
  const router = useRouter();
  const [text, setText] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<ErrorText>();
  const photos = items.filter(({ kind }) => kind === "photo");
  const voice = items.find(({ kind }) => kind === "voice");

  const add = (kind: MediaKind, blob: Blob, extension: string) =>
    setItems((current) => [
      ...current,
      { key: crypto.randomUUID(), kind, blob, extension, preview: URL.createObjectURL(blob) },
    ]);
  function remove(item: Item) {
    URL.revokeObjectURL(item.preview);
    setItems((current) => current.filter(({ key }) => key !== item.key));
  }

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    const room = MEDIA.photo.max - photos.length;
    setError(files.length > room ? "errPhotoCount" : undefined);
    setBusy(true);
    for (const file of files.slice(0, room)) {
      try {
        add("photo", await toJpeg(file), "jpg");
      } catch {
        setError("errPhoto");
      }
    }
    setBusy(false);
  }

  async function send(): Promise<ErrorText | undefined> {
    let paths: string[] = [];
    if (items.length) {
      const start = await startReply(slug, enquiryId, items.map(({ kind, extension }) => ({ kind, extension })));
      if (!start.ok) return start.error;
      for (const [index, item] of items.entries()) {
        const upload = () => sendFile("enquiry-media", start.data.uploads[index], item.blob);
        if (!(await upload()) && !(await upload())) return "errUpload";
      }
      paths = start.data.uploads.map(({ path }) => path);
    }
    const result = await sendReply(slug, enquiryId, text, paths);
    return result.ok ? undefined : result.error;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() && !items.length) return setError("errAnswer");
    setBusy(true);
    setError(undefined);
    try {
      const problem = await send();
      setError(problem);
      if (!problem) {
        items.forEach(({ preview }) => URL.revokeObjectURL(preview));
        setItems([]);
        setText("");
        router.refresh();
      }
    } catch (problem) {
      console.error("Reply not sent:", problem);
      setError("errUpload");
    }
    setBusy(false);
  }

  const removeButton = (item: Item) => (
    <button type="button" onClick={() => remove(item)} className="min-h-12 px-3 text-red-700 underline">
      {texts.remove}
    </button>
  );

  return (
    <details open={open} className="rounded-xl border border-neutral-300 p-4">
      <summary className="min-h-8 cursor-pointer text-lg font-semibold">{texts.answer}</summary>
      <form onSubmit={submit} className="mt-3">
        <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4">
          <textarea
            aria-label={texts.answer}
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={4}
            maxLength={4000}
            className="w-full rounded-lg border border-neutral-400 bg-white px-3 py-3 text-base"
          />
          {photos.length > 0 && (
            <ul className="grid grid-cols-3 gap-2">
              {photos.map((item) => (
                <li key={item.key} className="text-center text-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.preview} alt="" className="aspect-square w-full rounded-lg object-cover" />
                  {removeButton(item)}
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm text-neutral-600">{texts.mediaPrivacy}</p>
          <label className="flex min-h-14 cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-neutral-400 px-4 text-center font-medium focus-within:outline-2">
            {texts.addPhotos}
            <input type="file" accept="image/*" multiple className="sr-only" onChange={addPhotos} />
          </label>
          {voice ? (
            <div className="text-center">
              <audio src={voice.preview} controls className="w-full" />
              {removeButton(voice)}
            </div>
          ) : (
            <VoiceRecorder
              t={texts}
              disabled={busy}
              onBusy={setRecording}
              onDone={(audio, extension) => {
                setError(undefined);
                add("voice", audio, extension);
              }}
              onError={() => setError("errMic")}
            />
          )}
          <button
            disabled={busy || recording}
            className="min-h-14 rounded-lg px-4 text-lg font-semibold disabled:opacity-60"
            style={colours}
          >
            {busy ? texts.saving : texts.sendAnswer}
          </button>
          {error && (
            <p role="alert" className="text-red-700">
              {texts[error]}
            </p>
          )}
        </fieldset>
      </form>
    </details>
  );
}
