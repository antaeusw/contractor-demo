"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import type { QuoteFile, Suggestion } from "@/lib/import-proposals";
import { supabase } from "@/lib/supabase";
import { readUploadedQuote, startUpload } from "./actions";
import { ProposalCard } from "./proposal-card";

const MAX_FILES = 10;
const MAX_BYTES = 10 * 1024 * 1024;

type Item = {
  id: string;
  file: File;
  status: "waiting" | "working" | "done" | "error";
  message?: string;
  quote?: QuoteFile;
  suggestions?: Suggestion[];
};

const STATUS = {
  waiting: "En espera",
  working: "Leyendo... puede tardar un par de minutos",
  done: "Leído",
  error: "Error",
};

// Makes photos smaller, so phone pictures upload quickly.
async function toJpeg(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 2400 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d")!;
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No JPEG"))), "image/jpeg", 0.88),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function readFile(file: File): Promise<Pick<Item, "status" | "message" | "quote" | "suggestions">> {
  const failed = (message: string) => ({ status: "error" as const, message });
  let extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  let body: Blob = file;

  if (["jpg", "jpeg", "png"].includes(extension)) {
    try {
      body = await toJpeg(file);
    } catch {
      return failed("No se puede abrir la foto.");
    }
    extension = "jpg";
  }
  if (!["pdf", "jpg", "csv", "xlsx"].includes(extension)) {
    return failed("Usa PDF, JPG, PNG, XLSX o CSV.");
  }
  if (body.size > MAX_BYTES) return failed("El archivo supera los 10 MB.");

  const upload = await startUpload(extension);
  if (!upload.ok) return failed(upload.message);
  const { path, token, contentType } = upload.data;
  const { error } = await supabase.storage
    .from("past-quotes")
    .uploadToSignedUrl(path, token, new Blob([body], { type: contentType }), { contentType });
  if (error) {
    console.error("Upload failed:", error);
    return failed("No se ha podido subir el archivo.");
  }

  const result = await readUploadedQuote(path);
  if (!result.ok) return failed(result.message);
  return {
    status: "done",
    quote: { path, quoteDate: result.data.quoteDate },
    suggestions: result.data.suggestions,
  };
}

export function ImportQuotes() {
  const [items, setItems] = useState<Item[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [decided, setDecided] = useState(0);

  const found = items.reduce((total, item) => total + (item.suggestions?.length ?? 0), 0);
  const pending = found - decided;
  const waiting = items.filter((item) => item.status === "waiting" || item.status === "error");

  // Suggestions are not saved until accepted, so warn before leaving the page.
  useEffect(() => {
    if (!busy && pending === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy, pending]);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    const room = MAX_FILES - items.length;
    setMessage(files.length > room ? `Puedes subir ${MAX_FILES} archivos como máximo.` : "");
    setItems([
      ...items,
      ...files.slice(0, room).map((file, index) => ({
        id: `${Date.now()}-${index}`,
        file,
        status: "waiting" as const,
      })),
    ]);
  }

  async function start() {
    setBusy(true);
    for (const { id, file } of waiting) {
      const update = (values: Partial<Item>) =>
        setItems((list) => list.map((item) => (item.id === id ? { ...item, ...values } : item)));
      update({ status: "working", message: undefined });
      try {
        update(await readFile(file));
      } catch (error) {
        console.error("Import failed:", error);
        update({ status: "error", message: "Se ha perdido la conexión. Inténtalo de nuevo." });
      }
    }
    setBusy(false);
  }

  return (
    <>
      <div className="flex flex-col gap-4">
        <label className="flex min-h-14 cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-neutral-400 px-4 py-4 text-center font-medium focus-within:outline-2 has-disabled:opacity-50">
          Elegir archivos (PDF, foto, Excel o CSV)
          <input
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png,.xlsx,.csv"
            className="sr-only"
            disabled={busy || items.length >= MAX_FILES}
            onChange={choose}
          />
        </label>

        {items.length > 0 && (
          <ul className="flex flex-col gap-2">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 rounded-lg bg-neutral-100 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{item.file.name}</p>
                  <p
                    role="status"
                    className={`text-sm ${item.status === "error" ? "text-red-700" : "text-neutral-600"}`}
                  >
                    {item.message ?? STATUS[item.status]}
                  </p>
                </div>
                {!busy && item.status !== "done" && (
                  <button
                    type="button"
                    className="min-h-11 px-2 text-sm underline"
                    onClick={() => setItems(items.filter((other) => other.id !== item.id))}
                  >
                    Quitar
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        <label className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 h-5 w-5 shrink-0"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
          />
          <span>
            He quitado los datos personales de mis clientes (nombre, dirección, teléfono, email y
            DNI). Los archivos se leen con una IA que puede procesarlos fuera de la UE.
          </span>
        </label>

        <button
          type="button"
          disabled={busy || !confirmed || waiting.length === 0}
          onClick={start}
          className="rounded-lg bg-neutral-900 px-4 py-4 font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Leyendo..." : "Leer presupuestos"}
        </button>
        {message && <p role="alert" className="text-red-700">{message}</p>}
      </div>

      {items.some((item) => item.status === "done") && (
        <section className="mt-10">
          <h2 className="text-xl font-bold">Aprendido de tus presupuestos</h2>
          <p className="mb-5 text-neutral-600">
            {pending > 0
              ? `Quedan ${pending} por revisar. Solo se guarda lo que aceptes.`
              : "Todo revisado."}
          </p>
          {items.map(
            (item) =>
              item.quote && (
                <div key={item.id} className="mb-8">
                  <h3 className="mb-3 font-medium break-words">{item.file.name}</h3>
                  {item.suggestions?.length === 0 && <p>No hemos encontrado nada nuevo.</p>}
                  <ul className="flex flex-col gap-4">
                    {item.suggestions?.map((suggestion, index) => (
                      <ProposalCard
                        key={index}
                        suggestion={suggestion}
                        quote={item.quote!}
                        onDecided={() => setDecided((count) => count + 1)}
                      />
                    ))}
                  </ul>
                </div>
              ),
          )}
        </section>
      )}
    </>
  );
}
