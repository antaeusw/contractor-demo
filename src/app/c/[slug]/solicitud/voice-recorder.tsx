"use client";

import { useEffect, useRef, useState } from "react";
import type { RequestTexts } from "@/lib/request-texts";

const MAX_SECONDS = 180;
// The first type the phone can record. MP4 plays on the most phones.
const TYPES = [
  ["audio/mp4;codecs=mp4a.40.2", "m4a"],
  ["audio/mp4", "m4a"],
  ["audio/webm;codecs=opus", "webm"],
  ["audio/webm", "webm"],
  ["audio/ogg", "ogg"],
];

export function VoiceRecorder({
  t,
  disabled,
  onBusy,
  onDone,
  onError,
}: {
  t: RequestTexts;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
  onDone: (audio: Blob, extension: string) => void;
  onError: () => void;
}) {
  const recorder = useRef<MediaRecorder>(undefined);
  const [state, setState] = useState<"idle" | "asking" | "recording">("idle");
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (state !== "recording") return;
    const started = Date.now();
    const timer = setInterval(() => {
      const passed = Math.floor((Date.now() - started) / 1000);
      setSeconds(passed);
      if (passed >= MAX_SECONDS && recorder.current?.state === "recording") recorder.current.stop();
    }, 250);
    return () => clearInterval(timer);
  }, [state]);

  // Switch the microphone off when leaving the page.
  useEffect(
    () => () => recorder.current?.stream.getTracks().forEach((track) => track.stop()),
    [],
  );

  async function start() {
    setState("asking");
    onBusy(true);
    let stream: MediaStream | undefined;
    const finish = () => {
      stream?.getTracks().forEach((track) => track.stop());
      setState("idle");
      onBusy(false);
    };
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const [type, extension] = TYPES.find(([name]) => MediaRecorder.isTypeSupported(name))!;
      const current = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 64_000 });
      const parts: Blob[] = [];
      current.ondataavailable = (event) => parts.push(event.data);
      current.onstop = () => {
        finish();
        const audio = new Blob(parts, { type: type.split(";")[0] });
        if (audio.size) onDone(audio, extension);
        else onError();
      };
      recorder.current = current;
      current.start();
      setSeconds(0);
      setState("recording");
    } catch (error) {
      console.error("Could not record:", error);
      finish();
      onError();
    }
  }

  const recording = state === "recording";
  return (
    <button
      type="button"
      disabled={disabled || state === "asking"}
      onClick={() => (recording ? recorder.current?.stop() : start())}
      className={`min-h-14 w-full rounded-lg border-2 px-4 font-semibold disabled:opacity-50 ${
        recording ? "border-red-700 bg-red-700 text-white" : "border-neutral-400"
      }`}
    >
      {recording
        ? `■ ${t.stop} · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
        : `● ${t.record}`}
    </button>
  );
}
