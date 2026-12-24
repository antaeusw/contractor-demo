import "server-only";

// Mistral's EU address only. Never change this to the global one.
const URL = "https://api.eu.mistral.ai/v1/audio/transcriptions";
const MODEL = "voxtral-mini-transcribe-3-0";

// Turns speech into text in the language spoken. Empty if nobody speaks.
export async function transcribe(audio: Blob, extension: string, terms: string[]) {
  const key = process.env.MISTRAL_API_KEY;
  if (!key) throw new Error("MISTRAL_API_KEY is missing");

  const form = new FormData();
  form.set("model", MODEL);
  form.set("file", audio, `audio.${extension}`); // a neutral name: nothing about the customer
  for (const term of terms) form.append("context_bias", term);

  const response = await fetch(URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) {
    throw new Error(`Transcription failed: ${response.status} ${(await response.text()).slice(0, 300)}`);
  }
  const { text } = (await response.json()) as { text?: string };
  return (text ?? "").trim();
}
