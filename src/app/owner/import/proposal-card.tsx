"use client";

import { useState, type FormEvent } from "react";
import type { Draft, QuoteFile, Suggestion } from "@/lib/import-proposals";
import { lineNames } from "@/lib/money-texts";
import { fillText, type OwnerTexts } from "@/lib/owner-texts";
import { decide } from "./actions";

function labels(t: OwnerTexts, language: string): Record<Draft["kind"], string> {
  const names = lineNames(language);
  return {
    service: t.kindService,
    material: t.material,
    hourly_rate: t.hourlyPrice,
    ohp_percent: names.ohp,
    materials_handling_percent: names.materials_handling,
    default_iva_percent: "IVA",
    typical_inclusions: t.typicalIn,
    typical_exclusions: t.typicalOut,
  };
}

const number = (value: number) => value.toLocaleString("es-ES", { maximumFractionDigits: 4 });
const euros = (value: number) =>
  value.toLocaleString("es-ES", { style: "currency", currency: "EUR" });

export function ProposalCard({
  t,
  language,
  suggestion,
  quote,
  onDecided,
}: {
  t: OwnerTexts;
  language: string;
  suggestion: Suggestion;
  quote: QuoteFile;
  onDecided: () => void;
}) {
  const [draft, setDraft] = useState(suggestion.draft);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<"accept" | "ignore">();

  const label = labels(t, language)[draft.kind];
  const incomplete =
    draft.kind === "service" &&
    (draft.setup_cleanup_hours === null || draft.labour_hours_per_unit === null);

  async function choose(decision: "accept" | "ignore") {
    setSaving(true);
    setError("");
    try {
      const edited = JSON.stringify(draft) !== JSON.stringify(suggestion.draft);
      const answer = await decide(decision, draft, quote, edited);
      if (answer.ok) {
        setResult(decision);
        onDecided();
      } else {
        setError(answer.message);
      }
    } catch (problem) {
      console.error("Could not save the decision:", problem);
      setError(t.errLost);
    }
    setSaving(false);
  }

  if (result) {
    return (
      <li className="rounded-xl border border-neutral-200 bg-neutral-50 p-4" role="status">
        <span className={result === "accept" ? "font-semibold text-green-800" : "font-semibold text-neutral-600"}>
          {result === "accept" ? `✓ ${t.savedMark}` : t.ignored}
        </span>{" "}
        · {label}
        {"name" in draft && `: ${typeof draft.name === "string" ? draft.name : draft.name.es}`}
      </li>
    );
  }

  return (
    <li className="rounded-xl border border-neutral-300 p-4">
      <p className="text-sm font-medium text-neutral-600">{label}</p>
      {editing ? (
        <EditForm
          t={t}
          draft={draft}
          onCancel={() => setEditing(false)}
          onSave={(next) => {
            setDraft(next);
            setEditing(false);
          }}
        />
      ) : (
        <>
          <Summary t={t} language={language} draft={draft} />
          {suggestion.reason && <p className="mt-2 text-sm text-neutral-600">{suggestion.reason}</p>}
          {suggestion.current && (
            <p className="mt-2 rounded-lg bg-amber-100 px-3 py-2 text-sm">
              {t.replaces}: {suggestion.current}
            </p>
          )}
          {incomplete && (
            <p className="mt-2 text-sm text-red-700">
              {t.missingHours}
            </p>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={saving || incomplete}
              onClick={() => choose("accept")}
              className="min-h-12 rounded-lg bg-green-800 font-semibold text-white disabled:opacity-50"
            >
              {t.accept}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setEditing(true)}
              className="min-h-12 rounded-lg border border-neutral-400 font-medium disabled:opacity-50"
            >
              {t.edit}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => choose("ignore")}
              className="min-h-12 rounded-lg border border-neutral-400 font-medium disabled:opacity-50"
            >
              {t.ignore}
            </button>
          </div>
        </>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    </li>
  );
}

function Summary({ t, language, draft }: { t: OwnerTexts; language: string; draft: Draft }) {
  const names = lineNames(language);
  const hours = (value: number | null) => (value === null ? t.missing : `${number(value)} h`);
  if (draft.kind === "service") {
    return (
      <>
        <p className="text-lg font-semibold break-words">{draft.name.es}</p>
        <p>{names.setup_cleanup}: {hours(draft.setup_cleanup_hours)}</p>
        <p>
          {names.labour}: {hours(draft.labour_hours_per_unit)} {fillText(t.perUnit, { unit: draft.unit })}
        </p>
      </>
    );
  }
  if (draft.kind === "material") {
    return (
      <>
        <p className="text-lg font-semibold break-words">{draft.name}</p>
        <p>
          {euros(draft.unit_price)} {fillText(t.perUnit, { unit: draft.unit })}, {t.withoutIva}
        </p>
      </>
    );
  }
  if ("items" in draft) {
    return (
      <ul className="mt-1 list-disc pl-5">
        {draft.items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    );
  }
  return (
    <p className="text-lg font-semibold">
      {draft.kind === "hourly_rate" ? `${euros(draft.value)} / ${t.hourWord}` : `${number(draft.value)} %`}
    </p>
  );
}

const inputStyle = "w-full rounded-lg border border-neutral-400 bg-white px-3 py-3 text-base font-normal";

function EditForm({
  t,
  draft,
  onSave,
  onCancel,
}: {
  t: OwnerTexts;
  draft: Draft;
  onSave: (draft: Draft) => void;
  onCancel: () => void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const value = (name: string) => Number(text(name));

    if (draft.kind === "service") {
      onSave({
        ...draft,
        name: { ...draft.name, es: text("name") },
        unit: text("unit"),
        setup_cleanup_hours: value("setup"),
        labour_hours_per_unit: value("labour"),
      });
    } else if (draft.kind === "material") {
      onSave({ ...draft, name: text("name"), unit: text("unit"), unit_price: value("price") });
    } else if ("items" in draft) {
      onSave({
        ...draft,
        items: text("items").split("\n").map((line) => line.trim()).filter(Boolean),
      });
    } else {
      onSave({ ...draft, value: value("value") } as Draft);
    }
  }

  return (
    <form onSubmit={submit} className="mt-2 flex flex-col gap-3">
      {(draft.kind === "service" || draft.kind === "material") && (
        <>
          <Field label={t.fieldName}>
            <input
              name="name"
              required
              maxLength={200}
              className={inputStyle}
              defaultValue={draft.kind === "service" ? draft.name.es : draft.name}
            />
          </Field>
          <Field label={t.unitHint}>
            <input name="unit" required maxLength={20} className={inputStyle} defaultValue={draft.unit} />
          </Field>
        </>
      )}
      {draft.kind === "service" && (
        <>
          <NumberField name="setup" label={t.setupHours} value={draft.setup_cleanup_hours} max={1000} />
          <NumberField name="labour" label={t.labourPerUnit} value={draft.labour_hours_per_unit} max={1000} />
        </>
      )}
      {draft.kind === "material" && (
        <NumberField name="price" label={t.unitPrice} value={draft.unit_price} max={1000000} step="0.01" />
      )}
      {"items" in draft && (
        <Field label={t.onePerLinePlain}>
          <textarea name="items" required rows={6} className={inputStyle} defaultValue={draft.items.join("\n")} />
        </Field>
      )}
      {draft.kind === "default_iva_percent" ? (
        <Field label="IVA">
          <select name="value" className={inputStyle} defaultValue={draft.value}>
            <option value="21">21 %</option>
            <option value="10">10 %</option>
          </select>
        </Field>
      ) : (
        "value" in draft && (
          <NumberField
            name="value"
            label={draft.kind === "hourly_rate" ? t.hourlyRate : t.percentage}
            value={draft.value}
            max={draft.kind === "hourly_rate" ? 10000 : 100}
            step="0.01"
          />
        )
      )}
      <div className="mt-1 grid grid-cols-2 gap-2">
        <button className="min-h-12 rounded-lg bg-neutral-900 font-semibold text-white">{t.doneButton}</button>
        <button type="button" onClick={onCancel} className="min-h-12 rounded-lg border border-neutral-400 font-medium">
          {t.cancel}
        </button>
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

function NumberField({
  name,
  label,
  value,
  max,
  step = "0.0001",
}: {
  name: string;
  label: string;
  value: number | null;
  max: number;
  step?: string;
}) {
  return (
    <Field label={label}>
      <input
        name={name}
        type="number"
        inputMode="decimal"
        required
        min={0}
        max={max}
        step={step}
        className={inputStyle}
        defaultValue={value ?? ""}
      />
    </Field>
  );
}
