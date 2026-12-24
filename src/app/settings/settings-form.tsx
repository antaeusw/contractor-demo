"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import type { Contractor, Language } from "@/lib/contractor";
import { LANGUAGE_NAMES } from "@/lib/request-texts";
import { sendFile } from "@/lib/upload-file";
import { saveSettings, startLogoUpload } from "./actions";

const LANGUAGES = [
  ["es", "Español"],
  ["en", "Inglés"],
  ["de", "Alemán"],
  ["sv", "Sueco"],
  ["fi", "Finés"],
  ["fr", "Francés"],
] as const;

// Turns any picture the browser can open into a PNG of at most 512 pixels.
async function toPng(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 512 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("No PNG"))),
        "image/png",
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Settings = Contractor & { owner_language: Language };

export function SettingsForm({ contractor }: { contractor: Settings }) {
  const [form, setForm] = useState(contractor);
  const [newLogo, setNewLogo] = useState<{ blob: Blob; preview: string }>();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();

  function change(values: Partial<Settings>) {
    setForm((current) => ({ ...current, ...values }));
    setMessage(undefined);
  }

  async function chooseLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setMessage(undefined);
    try {
      const blob = await toPng(file);
      setNewLogo({ blob, preview: URL.createObjectURL(blob) });
    } catch {
      setMessage({
        text: "No se puede usar esta imagen. Prueba con un archivo PNG o JPG.",
        error: true,
      });
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const name = form.name.trim();
    if (!name) {
      setMessage({ text: "Escribe el nombre de la empresa.", error: true });
      return;
    }
    if (form.languages.length === 0) {
      setMessage({ text: "Elige al menos un idioma.", error: true });
      return;
    }

    setSaving(true);
    setMessage(undefined);
    try {
      let logoPath: string | null = null;
      if (newLogo) {
        const upload = await startLogoUpload();
        if (!upload.ok) throw new Error(upload.message);
        if (!(await sendFile("logos", upload.data, newLogo.blob))) throw new Error("Logo not sent");
        logoPath = upload.data.path;
      }

      const { primary_colour, secondary_colour, languages, owner_language } = form;
      const result = await saveSettings(
        { name, primary_colour, secondary_colour, languages: languages as Language[], owner_language },
        logoPath,
      );
      if (!result.ok) {
        setMessage({ text: result.message, error: true });
        return;
      }

      setForm({ ...form, name, logo_url: result.data });
      setNewLogo(undefined);
      setMessage({ text: "Cambios guardados." });
    } catch (error) {
      console.error("Could not save settings:", error);
      setMessage({
        text: "No se han podido guardar los cambios. Inténtalo de nuevo.",
        error: true,
      });
    } finally {
      setSaving(false);
    }
  }

  const logo = newLogo?.preview ?? form.logo_url;

  return (
    <form onSubmit={save}>
      <fieldset disabled={saving} className="flex flex-col gap-7">
        <label className="flex flex-col gap-2 font-medium">
          Nombre de la empresa
          <input
            className="rounded-lg border border-neutral-400 px-3 py-3 text-base font-normal"
            value={form.name}
            maxLength={60}
            required
            onChange={(event) => change({ name: event.target.value })}
          />
        </label>

        <label className="flex flex-col gap-2 font-medium">
          Idioma del propietario / Owner language
          <span className="-mt-1 text-sm font-normal text-neutral-600">
            Los mensajes de tus clientes se traducen a este idioma.
          </span>
          <select
            value={form.owner_language}
            onChange={(event) => change({ owner_language: event.target.value as Language })}
            className="min-h-12 rounded-lg border border-neutral-400 bg-white px-3 text-base font-normal"
          >
            {LANGUAGES.map(([code]) => (
              <option key={code} value={code} lang={code}>
                {LANGUAGE_NAMES[code]}
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-col gap-2">
          <label htmlFor="logo" className="font-medium">
            Logotipo
          </label>
          {logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logo}
              alt="Logotipo actual"
              className="h-28 w-28 rounded-lg border border-neutral-300 object-contain p-2"
            />
          )}
          <input
            id="logo"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={chooseLogo}
            className="w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-neutral-200 file:px-4 file:py-3 file:font-medium"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <ColourPicker
            label="Color principal"
            value={form.primary_colour}
            onChange={(primary_colour) => change({ primary_colour })}
          />
          <ColourPicker
            label="Color secundario"
            value={form.secondary_colour}
            onChange={(secondary_colour) => change({ secondary_colour })}
          />
        </div>

        <fieldset>
          <legend className="mb-2 font-medium">Idiomas de tus clientes</legend>
          <div className="grid grid-cols-2 gap-x-4">
            {LANGUAGES.map(([code, label]) => (
              <label key={code} className="flex min-h-12 items-center gap-3">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={form.languages.includes(code)}
                  onChange={(event) =>
                    change({
                      languages: LANGUAGES.map(([c]) => c as string).filter((c) =>
                        c === code ? event.target.checked : form.languages.includes(c),
                      ),
                    })
                  }
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <button className="rounded-lg bg-neutral-900 px-4 py-4 font-semibold text-white disabled:opacity-60">
          {saving ? "Guardando..." : "Guardar cambios"}
        </button>
      </fieldset>

      <p
        role="status"
        className={`mt-4 min-h-6 ${message?.error ? "text-red-700" : "text-green-800"}`}
      >
        {message?.text}
      </p>

      <a href={`/c/${form.slug}`} className="inline-block py-3 underline">
        Ver la página de tus clientes
      </a>
    </form>
  );
}

function ColourPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-2 font-medium">
      {label}
      <input
        type="color"
        className="h-14 w-full rounded-lg border border-neutral-400 p-1"
        value={value.toLowerCase()}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
