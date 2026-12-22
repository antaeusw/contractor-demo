"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { Supplier } from "@/lib/suppliers";
import { saveSupplier } from "./actions";

const FIELDS = [
  { name: "name", label: "Nombre", required: true, maxLength: 120 },
  { name: "trade", label: "Gremio (electricidad, pintura...)", maxLength: 80 },
  { name: "contact", label: "Persona de contacto", maxLength: 120 },
  { name: "phone", label: "Teléfono", type: "tel", maxLength: 40 },
  { name: "email", label: "Email", type: "email", maxLength: 200 },
  { name: "website", label: "Web o enlace al catálogo", inputMode: "url", maxLength: 500 },
  { name: "account_number", label: "Número de cliente", maxLength: 80 },
] as const;

const inputStyle = "w-full rounded-lg border border-neutral-400 px-3 py-3 text-base font-normal";

export function SupplierForm({ supplier }: { supplier?: Supplier }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setSaving(true);
    setMessage(undefined);
    try {
      const result = await saveSupplier(supplier?.id ?? null, values);
      if (!result.ok) setMessage({ text: result.message, error: true });
      else if (supplier) setMessage({ text: "Cambios guardados." });
      else router.push(`/owner/proveedores/${result.data}`);
    } catch (error) {
      console.error("Could not save the supplier:", error);
      setMessage({ text: "Se ha perdido la conexión. Inténtalo de nuevo.", error: true });
    }
    setSaving(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {FIELDS.map(({ name, label, ...input }) => (
        <label key={name} className="flex flex-col gap-1 font-medium">
          {label}
          <input name={name} className={inputStyle} defaultValue={supplier?.[name] ?? ""} {...input} />
        </label>
      ))}
      {supplier?.website && (
        <a href={supplier.website} target="_blank" rel="noopener noreferrer" className="py-1 underline">
          Abrir la web del proveedor
        </a>
      )}
      <label className="flex flex-col gap-1 font-medium">
        Descuento sobre tarifa (%)
        <input
          name="discount_percent"
          type="number"
          inputMode="decimal"
          min={0}
          max={100}
          step="0.01"
          required
          className={inputStyle}
          defaultValue={supplier?.discount_percent ?? 0}
        />
        <span className="text-sm font-normal text-neutral-600">
          Se aplica a las próximas tarifas que importes. No cambia los precios ya guardados.
        </span>
      </label>
      <label className="flex flex-col gap-1 font-medium">
        Notas
        <textarea name="notes" rows={4} maxLength={2000} className={inputStyle} defaultValue={supplier?.notes ?? ""} />
      </label>
      <button
        disabled={saving}
        className="rounded-lg bg-neutral-900 px-4 py-4 font-semibold text-white disabled:opacity-60"
      >
        {saving ? "Guardando..." : supplier ? "Guardar cambios" : "Añadir proveedor"}
      </button>
      <p role="status" className={`min-h-6 ${message?.error ? "text-red-700" : "text-green-800"}`}>
        {message?.text}
      </p>
    </form>
  );
}
