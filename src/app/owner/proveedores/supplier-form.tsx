"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { OwnerTexts } from "@/lib/owner-texts";
import type { Supplier } from "@/lib/suppliers";
import { saveSupplier } from "./actions";

const FIELDS = [
  { name: "name", label: "fieldName", required: true, maxLength: 120 },
  { name: "trade", label: "fieldTrade", maxLength: 80 },
  { name: "contact", label: "fieldContact", maxLength: 120 },
  { name: "phone", label: "fieldPhone", type: "tel", maxLength: 40 },
  { name: "email", label: null, type: "email", maxLength: 200 },
  { name: "website", label: "fieldWebsite", inputMode: "url", maxLength: 500 },
  { name: "account_number", label: "fieldAccount", maxLength: 80 },
] as const;

const inputStyle = "w-full rounded-lg border border-neutral-400 px-3 py-3 text-base font-normal";

export function SupplierForm({ t, supplier }: { t: OwnerTexts; supplier?: Supplier }) {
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
      else if (supplier) setMessage({ text: t.changesSaved });
      else router.push(`/owner/proveedores/${result.data}`);
    } catch (error) {
      console.error("Could not save the supplier:", error);
      setMessage({ text: t.errLost, error: true });
    }
    setSaving(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {FIELDS.map(({ name, label, ...input }) => (
        <label key={name} className="flex flex-col gap-1 font-medium">
          {label === null ? "Email" : t[label]}
          <input name={name} className={inputStyle} defaultValue={supplier?.[name] ?? ""} {...input} />
        </label>
      ))}
      {supplier?.website && (
        <a href={supplier.website} target="_blank" rel="noopener noreferrer" className="py-1 underline">
          {t.openWebsite}
        </a>
      )}
      <label className="flex flex-col gap-1 font-medium">
        {t.fieldDiscount}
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
          {t.discountHint}
        </span>
      </label>
      <label className="flex flex-col gap-1 font-medium">
        {t.fieldNotes}
        <textarea name="notes" rows={4} maxLength={2000} className={inputStyle} defaultValue={supplier?.notes ?? ""} />
      </label>
      <button
        disabled={saving}
        className="rounded-lg bg-neutral-900 px-4 py-4 font-semibold text-white disabled:opacity-60"
      >
        {saving ? t.savingNow : supplier ? t.saveChanges : t.addSupplier}
      </button>
      <p role="status" className={`min-h-6 ${message?.error ? "text-red-700" : "text-green-800"}`}>
        {message?.text}
      </p>
    </form>
  );
}
