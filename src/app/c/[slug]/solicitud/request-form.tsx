"use client";

import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import type { Language } from "@/lib/contractor";
import {
  enquiryErrors,
  MEDIA,
  mediaType,
  type EnquiryField,
  type EnquiryInput,
  type MediaKind,
} from "@/lib/enquiry";
import { toJpeg } from "@/lib/photo";
import { LANGUAGE_NAMES, REQUEST_TEXTS, type ErrorText } from "@/lib/request-texts";
import { sendFile } from "@/lib/upload-file";
import { sendRequest, startRequest } from "./actions";
import { VoiceRecorder } from "./voice-recorder";

type Media = { key: string; kind: MediaKind; blob: Blob; extension: string; preview: string };
type Pin = { latitude: number; longitude: number };

const inputStyle = "w-full rounded-lg border border-neutral-400 bg-white px-3 py-3 text-base font-normal";
const pickStyle =
  "flex min-h-14 cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-neutral-400 px-4 text-center font-medium focus-within:outline-2 has-disabled:cursor-default has-disabled:opacity-50";

export function RequestForm({
  slug,
  contractorName,
  colours,
  languages,
  firstLanguage,
}: {
  slug: string;
  contractorName: string;
  colours: CSSProperties;
  languages: Language[];
  firstLanguage: Language;
}) {
  const [language, setLanguage] = useState(firstLanguage);
  const [media, setMedia] = useState<Media[]>([]);
  const [pin, setPin] = useState<Pin | null>(null);
  const [locating, setLocating] = useState(false);
  const [gated, setGated] = useState("");
  const [preparing, setPreparing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<EnquiryField | "media" | "form", ErrorText>>>({});
  const [progress, setProgress] = useState<{ n: number; total: number }>();
  const [done, setDone] = useState<string>(); // the number of the saved request
  // Files that already arrived, so trying again does not send them twice.
  const uploaded = useRef<{ keys: string; id: string; paths: string[] }>(undefined);
  const heading = useRef<HTMLHeadingElement>(null);

  const texts = REQUEST_TEXTS[language];
  const fill = (text: string) => text.replaceAll("{name}", () => contractorName);
  const sending = progress !== undefined;
  const ofKind = (kind: MediaKind) => media.filter((item) => item.kind === kind);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (!sending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [sending]);

  useEffect(() => {
    if (!done) return;
    window.scrollTo(0, 0);
    heading.current?.focus();
  }, [done]);

  const setError = (field: keyof typeof errors, error?: ErrorText) =>
    setErrors((current) => ({ ...current, [field]: error }));

  function add(kind: MediaKind, blob: Blob, extension: string) {
    const item = { key: crypto.randomUUID(), kind, blob, extension, preview: URL.createObjectURL(blob) };
    setMedia((current) => [...current, item]);
  }

  function remove(item: Media) {
    URL.revokeObjectURL(item.preview);
    setMedia((current) => current.filter(({ key }) => key !== item.key));
  }

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    const room = MEDIA.photo.max - ofKind("photo").length;
    setError("media", files.length > room ? "errPhotoCount" : undefined);
    setPreparing(true);
    for (const file of files.slice(0, room)) {
      try {
        add("photo", await toJpeg(file), "jpg");
      } catch {
        setError("media", "errPhoto");
      }
    }
    setPreparing(false);
  }

  function addFile(kind: "video" | "voice", event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!mediaType(kind, extension) || file.size === 0 || file.size > MEDIA[kind].bytes) {
      return setError("media", kind === "video" ? "errVideo" : "errAudio");
    }
    setError("media");
    add(kind, file, extension);
  }

  function locate() {
    if (!navigator.geolocation) return setError("location", "errLocation");
    setLocating(true);
    setError("location");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPin({ latitude: coords.latitude, longitude: coords.longitude });
        setLocating(false);
      },
      () => {
        setError("location", "errLocation");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? "");
    const input: EnquiryInput = {
      language,
      name: text("name"),
      phone: text("phone"),
      email: text("email"),
      type: text("type") as EnquiryInput["type"],
      description: text("description"),
      hasVoice: ofKind("voice").length > 0,
      location: text("location"),
      pin,
      floor: text("floor"),
      lift: text("lift") as EnquiryInput["lift"],
      parking: text("parking") as EnquiryInput["parking"],
      unloading: text("unloading"),
      gated: text("gated") as EnquiryInput["gated"],
      gateNotes: text("gateNotes"),
      consent: (data.get("consent") === "on") as true,
    };
    const found = enquiryErrors(input);
    if (Object.keys(found).length) {
      setErrors({ ...found, form: "errCheck" });
      // The first field on the page with an error.
      const first = [...form.elements].find((element) => (element as HTMLInputElement).name in found);
      (first as HTMLElement | undefined)?.focus();
      return;
    }

    setErrors({});
    setProgress({ n: 0, total: 0 });
    try {
      const error = await send(input);
      if (error) setErrors({ form: error });
      else setDone(uploaded.current!.id);
    } catch (problem) {
      console.error("Request not sent:", problem);
      setErrors({ form: "errUpload" });
    }
    setProgress(undefined);
  }

  async function send(input: EnquiryInput): Promise<ErrorText | undefined> {
    const keys = media.map(({ key }) => key).join();
    if (uploaded.current?.keys !== keys) {
      const start = await startRequest(slug, media.map(({ kind, extension }) => ({ kind, extension })));
      if (!start.ok) return start.error;
      const { id, uploads } = start.data;
      for (const [index, item] of media.entries()) {
        setProgress({ n: index + 1, total: media.length });
        const upload = () => sendFile("enquiry-media", uploads[index], item.blob);
        if (!(await upload()) && !(await upload())) return "errUpload";
      }
      uploaded.current = { keys, id, paths: uploads.map(({ path }) => path) };
    }
    setProgress({ n: 0, total: 0 });
    const { id, paths } = uploaded.current!;
    const result = await sendRequest(slug, id, input, paths);
    return result.ok ? undefined : result.error;
  }

  if (done) {
    return (
      <main lang={language} className="mx-auto w-full max-w-lg p-6 pt-12 text-center">
        <p aria-hidden className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full text-4xl" style={colours}>
          ✓
        </p>
        <h1 ref={heading} tabIndex={-1} className="mb-3 text-2xl font-bold outline-none">
          {texts.doneTitle}
        </h1>
        <p className="mb-8 text-lg">{fill(texts.doneText)}</p>
        <p className="mb-4">{texts.keepLink}</p>
        <Link
          href={`/c/${slug}/solicitud/${done}`}
          prefetch={false}
          className="mb-6 flex min-h-14 items-center justify-center rounded-lg px-4 text-lg font-semibold"
          style={colours}
        >
          {texts.seeRequest}
        </Link>
        <Link href={`/c/${slug}`} className="inline-block py-3 underline">
          {texts.back}
        </Link>
      </main>
    );
  }

  const label = (text: string, optional = false) => (
    <span>
      {text} {optional && <span className="font-normal text-neutral-600">({texts.optional})</span>}
    </span>
  );
  const problem = (field: keyof typeof errors) =>
    errors[field] && (
      <span id={`${field}-error`} role="alert" className="text-sm font-normal text-red-700">
        {texts[errors[field]]}
      </span>
    );
  const mark = (field: EnquiryField) => ({
    name: field,
    "aria-invalid": errors[field] ? true : undefined,
    "aria-describedby": errors[field] ? `${field}-error` : undefined,
    className: `${inputStyle} ${errors[field] ? "border-red-700" : ""}`,
  });
  const yesNo = (field: "lift" | "parking" | "gated", question: string) => (
    <Choice
      name={field}
      question={label(question, true)}
      options={[["yes", texts.yes], ["no", texts.no], ["", texts.unsure]]}
      onChoose={field === "gated" ? setGated : undefined}
    />
  );
  const [video] = ofKind("video");
  const [voice] = ofKind("voice");
  const removeButton = (item: Media) => (
    <button type="button" onClick={() => remove(item)} className="min-h-12 px-3 text-red-700 underline">
      {texts.remove}
    </button>
  );

  return (
    <main lang={language} className="mx-auto w-full max-w-lg p-5 pb-16">
      <label className="mb-6 flex items-center justify-end gap-2 text-sm">
        {texts.language}
        <select
          value={language}
          disabled={sending}
          onChange={(event) => setLanguage(event.target.value as Language)}
          className="min-h-12 rounded-lg border border-neutral-400 bg-white px-3 text-base"
        >
          {languages.map((code) => (
            <option key={code} value={code} lang={code}>
              {LANGUAGE_NAMES[code]}
            </option>
          ))}
        </select>
      </label>
      <h1 className="mb-2 text-2xl font-bold">{texts.title}</h1>
      <p className="mb-8 text-neutral-700">{fill(texts.intro)}</p>

      <form onSubmit={submit} noValidate>
        <fieldset disabled={sending} className="flex min-w-0 flex-col gap-10">
          <Section title={texts.details}>
            <label className="flex flex-col gap-1 font-medium">
              {label(texts.name)}
              <input {...mark("name")} autoComplete="name" maxLength={120} />
              {problem("name")}
            </label>
            <label className="flex flex-col gap-1 font-medium">
              {label(texts.phone)}
              <input {...mark("phone")} type="tel" autoComplete="tel" maxLength={40} />
              <span className="text-sm font-normal text-neutral-600">{texts.phoneHint}</span>
              {problem("phone")}
            </label>
            <label className="flex flex-col gap-1 font-medium">
              {label(texts.email, true)}
              <input {...mark("email")} type="email" autoComplete="email" maxLength={200} />
              {problem("email")}
            </label>
            <div>
              <Choice
                name="type"
                question={label(texts.iAm)}
                options={[["homeowner", texts.homeowner], ["property_manager", texts.manager]]}
              />
              {problem("type")}
            </div>
          </Section>

          <Section title={texts.job}>
            <label className="flex flex-col gap-1 font-medium">
              {label(texts.description)}
              <span className="text-sm font-normal text-neutral-600">{texts.descriptionHint}</span>
              <textarea {...mark("description")} rows={5} maxLength={4000} />
              {problem("description")}
            </label>

            <p className="rounded-lg bg-neutral-100 px-4 py-3 text-sm">{texts.mediaPrivacy}</p>

            <Group title={label(texts.photos, true)} hint={texts.photosHint}>
              {ofKind("photo").length > 0 && (
                <ul className="grid grid-cols-3 gap-2">
                  {ofKind("photo").map((item) => (
                    <li key={item.key} className="text-center text-sm">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={item.preview} alt="" className="aspect-square w-full rounded-lg object-cover" />
                      {removeButton(item)}
                    </li>
                  ))}
                </ul>
              )}
              <label className={pickStyle}>
                {preparing ? "..." : texts.addPhotos}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  disabled={preparing || ofKind("photo").length >= MEDIA.photo.max}
                  onChange={addPhotos}
                />
              </label>
            </Group>

            <Group title={label(texts.video, true)} hint={texts.videoHint}>
              {video ? (
                <div className="text-center">
                  <video src={video.preview} controls playsInline className="max-h-72 w-full rounded-lg bg-black" />
                  {removeButton(video)}
                </div>
              ) : (
                <label className={pickStyle}>
                  {texts.addVideo}
                  <input type="file" accept="video/*" className="sr-only" onChange={(event) => addFile("video", event)} />
                </label>
              )}
            </Group>

            <Group title={label(texts.voice, true)} hint={texts.voiceHint}>
              {voice ? (
                <div className="text-center">
                  <audio src={voice.preview} controls className="w-full" />
                  {removeButton(voice)}
                </div>
              ) : (
                <>
                  <VoiceRecorder
                    t={texts}
                    disabled={sending}
                    onBusy={setRecording}
                    onDone={(audio, extension) => {
                      setError("media");
                      add("voice", audio, extension);
                    }}
                    onError={() => setError("media", "errMic")}
                  />
                  <label className="flex min-h-12 cursor-pointer items-center justify-center underline focus-within:outline-2 has-disabled:opacity-50">
                    {texts.uploadAudio}
                    <input
                      type="file"
                      accept="audio/*,.m4a,.mp3,.ogg,.opus,.wav,.aac"
                      className="sr-only"
                      disabled={recording}
                      onChange={(event) => addFile("voice", event)}
                    />
                  </label>
                </>
              )}
            </Group>
            {problem("media")}
          </Section>

          <Section title={texts.place}>
            <label className="flex flex-col gap-1 font-medium">
              {label(texts.address)}
              <input {...mark("location")} autoComplete="street-address" maxLength={300} />
              {problem("location")}
            </label>
            {pin ? (
              <p className="flex items-center justify-between rounded-lg bg-green-50 pl-4 text-green-900">
                📍 {texts.located}
                <button type="button" onClick={() => setPin(null)} className="min-h-12 px-4 underline">
                  {texts.remove}
                </button>
              </p>
            ) : (
              <button
                type="button"
                disabled={locating}
                onClick={locate}
                className="min-h-14 rounded-lg border-2 border-neutral-400 px-4 font-semibold disabled:opacity-50"
              >
                📍 {locating ? texts.locating : texts.useLocation}
              </button>
            )}
          </Section>

          <Section title={texts.access}>
            <label className="flex flex-col gap-1 font-medium">
              {label(texts.floor, true)}
              <input {...mark("floor")} maxLength={60} />
            </label>
            {yesNo("lift", texts.lift)}
            {yesNo("parking", texts.parking)}
            <label className="flex flex-col gap-1 font-medium">
              {label(texts.unloading, true)}
              <input {...mark("unloading")} maxLength={300} />
            </label>
            {yesNo("gated", texts.gated)}
            {gated === "yes" && (
              <label className="flex flex-col gap-1 font-medium">
                {label(texts.gateNotes, true)}
                <input {...mark("gateNotes")} maxLength={300} />
                <span className="text-sm font-normal text-neutral-600">{texts.gateHint}</span>
              </label>
            )}
          </Section>

          <div className="flex flex-col gap-4">
            <p className="text-sm text-neutral-700">{fill(texts.privacy)}</p>
            <div>
              <label className="flex items-start gap-3 py-2">
                <input
                  type="checkbox"
                  name="consent"
                  aria-invalid={errors.consent ? true : undefined}
                  aria-describedby={errors.consent ? "consent-error" : undefined}
                  className="mt-0.5 h-6 w-6 shrink-0"
                />
                {fill(texts.consent)}
              </label>
              {problem("consent")}
            </div>
            <button
              disabled={sending || preparing || recording}
              className="min-h-14 rounded-lg px-4 text-lg font-semibold disabled:opacity-60"
              style={colours}
            >
              {!progress
                ? texts.send
                : progress.total
                  ? texts.uploading
                      .replace("{n}", String(progress.n))
                      .replace("{total}", String(progress.total))
                  : texts.saving}
            </button>
            <p role="status" className="min-h-6 text-center">
              {sending && texts.keepOpen}
            </p>
            {problem("form")}
          </div>
        </fieldset>
      </form>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5">
      <h2 className="border-b border-neutral-300 pb-2 text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Group({ title, hint, children }: { title: ReactNode; hint: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-medium">{title}</h3>
      <p className="-mt-1 text-sm text-neutral-600">{hint}</p>
      {children}
    </div>
  );
}

function Choice({
  name,
  question,
  options,
  onChoose,
}: {
  name: string;
  question: ReactNode;
  options: [value: string, label: string][];
  onChoose?: (value: string) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 font-medium">{question}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([value, text]) => (
          <label
            key={value}
            className="flex min-h-12 flex-1 cursor-pointer items-center gap-2 rounded-lg border border-neutral-400 px-3 has-checked:border-neutral-900 has-checked:bg-neutral-100"
          >
            <input type="radio" name={name} value={value} onChange={() => onChoose?.(value)} className="h-5 w-5 shrink-0" />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
