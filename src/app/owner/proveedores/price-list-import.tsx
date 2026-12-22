"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { netCents, showEuros, showPercent, today } from "@/lib/prices";
import { MAX_BYTES, sendFile } from "@/lib/upload-file";
import { decidePrices, readPriceList, startPriceListUpload, type PriceRow } from "./actions";

type Row = PriceRow & { key: string; status: "pending" | "accept" | "ignore" };

const BATCH = 500;
const LOST = "Se ha perdido la conexión. Inténtalo de nuevo.";

export function PriceListImport({ supplierId }: { supplierId: string }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [path, setPath] = useState("");
  const [date, setDate] = useState("");
  const [dateFound, setDateFound] = useState(true);
  const [progress, setProgress] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const pending = rows.filter((row) => row.status === "pending");
  const busy = saving || progress !== "";

  // Rows are not saved until accepted, so warn before leaving the page.
  useEffect(() => {
    if (!busy && pending.length === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy, pending.length]);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (pending.length && !confirm("Tienes filas sin revisar. ¿Quieres descartarlas?")) return;

    setError("");
    setRows([]);
    try {
      await read(file);
    } catch (problem) {
      console.error("Price list import failed:", problem);
      setError(LOST);
    }
    setProgress("");
  }

  async function read(file: File) {
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!["pdf", "csv", "xlsx"].includes(extension)) return setError("Usa un archivo XLSX, CSV o PDF.");
    if (file.size > MAX_BYTES) return setError("El archivo supera los 10 MB.");

    setProgress("Subiendo...");
    const upload = await startPriceListUpload(extension);
    if (!upload.ok) return setError(upload.message);
    if (!(await sendFile("price-lists", upload.data, file))) {
      return setError("No se ha podido subir el archivo.");
    }
    setPath(upload.data.path);

    const all: Row[] = [];
    const used = new Set<string>();
    let listDate: string | null = null;
    let parts = 1;
    for (let part = 0; part < parts; part++) {
      setProgress(parts > 1 ? `Leyendo parte ${part + 1} de ${parts}...` : "Leyendo... puede tardar un par de minutos");
      const result = await readPriceList(supplierId, upload.data.path, part);
      if (!result.ok) {
        setError(all.length ? `${result.message} Solo se ha leído una parte de la tarifa.` : result.message);
        break;
      }
      parts = result.data.parts;
      listDate ??= result.data.listDate;
      for (const row of result.data.rows) {
        // Each price book item can only be updated once: later matches become new items.
        const repeated = row.itemId !== null && used.has(row.itemId);
        if (row.itemId) used.add(row.itemId);
        all.push({
          ...row,
          ...(repeated && { itemId: null, name: row.listName.slice(0, 200), oldPrice: null, oldSupplier: null }),
          key: String(all.length),
          status: "pending",
        });
      }
      setRows([...all]);
      setDate(listDate ?? today());
      setDateFound(listDate !== null);
    }
    if (all.length === 0) setError((current) => current || "No hemos encontrado precios en el archivo.");
  }

  async function decide(decision: "accept" | "ignore", chosen: Row[]) {
    setSaving(true);
    setError("");
    try {
      for (let start = 0; start < chosen.length; start += BATCH) {
        const batch = chosen.slice(start, start + BATCH);
        const result = await decidePrices(
          decision,
          supplierId,
          path,
          date,
          batch.map(({ itemId, name, unit, listPrice, discount }) => ({ itemId, name, unit, listPrice, discount })),
        );
        if (!result.ok) {
          setError(result.message);
          break;
        }
        const keys = new Set(batch.map((row) => row.key));
        setRows((list) => list.map((row) => (keys.has(row.key) ? { ...row, status: decision } : row)));
      }
    } catch (problem) {
      console.error("Could not save the prices:", problem);
      setError(LOST);
    }
    setSaving(false);
  }

  return (
    <section>
      <h2 className="mb-2 text-xl font-bold">Importar tarifa</h2>
      <p className="mb-4 text-neutral-600">
        Sube la lista de precios del proveedor. La leerá una IA y tú decides qué precios guardar.
      </p>
      <label className="flex min-h-14 cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-neutral-400 px-4 py-4 text-center font-medium focus-within:outline-2 has-disabled:opacity-50">
        {progress || "Elegir archivo (Excel, CSV o PDF)"}
        <input type="file" accept=".xlsx,.csv,.pdf" className="sr-only" disabled={busy} onChange={choose} />
      </label>
      {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}

      {rows.length > 0 && (
        <div className="mt-6">
          <label className="flex flex-col gap-1 font-medium">
            Fecha de la tarifa
            <input
              type="date"
              required
              value={date}
              disabled={busy}
              onChange={(event) => setDate(event.target.value)}
              className="w-full rounded-lg border border-neutral-400 px-3 py-3 text-base font-normal"
            />
          </label>
          {!dateFound && (
            <p className="mt-1 text-sm text-red-700">
              El archivo no muestra la fecha. Hemos puesto la de hoy: cámbiala si no es correcta.
            </p>
          )}
          <div className="my-4 flex items-center justify-between gap-4">
            <p role="status">{pending.length ? `Quedan ${pending.length} por revisar.` : "Todo revisado."}</p>
            {pending.length > 0 && (
              <button
                type="button"
                disabled={busy || !date}
                onClick={() => decide("accept", pending)}
                className="min-h-12 rounded-lg bg-green-800 px-4 font-semibold text-white disabled:opacity-50"
              >
                Aceptar todo ({pending.length})
              </button>
            )}
          </div>

          <table className="w-full table-fixed text-sm">
            <thead className="text-left text-neutral-600">
              <tr>
                <th scope="col" className="p-1 font-medium">Antes</th>
                <th scope="col" className="p-1 font-medium">Tarifa</th>
                <th scope="col" className="p-1 font-medium">Dto.</th>
                <th scope="col" className="p-1 font-medium">Neto</th>
              </tr>
            </thead>
            {rows.map((row) => (
              <PriceRows key={row.key} row={row} disabled={busy || !date} onDecide={(decision) => decide(decision, [row])} />
            ))}
          </table>
        </div>
      )}
    </section>
  );
}

function PriceRows({
  row,
  disabled,
  onDecide,
}: {
  row: Row;
  disabled: boolean;
  onDecide: (decision: "accept" | "ignore") => void;
}) {
  const net = netCents(row.listPrice, row.discount) / 100;
  const change = row.oldPrice ? ((net - row.oldPrice) / row.oldPrice) * 100 : null;

  return (
    <tbody className="border-t border-neutral-300">
      <tr>
        <th scope="rowgroup" colSpan={4} className="px-1 pt-3 text-left font-normal">
          <span className="text-base font-semibold break-words">{row.name}</span>{" "}
          <span className="text-neutral-600">por {row.unit}</span>
          {row.itemId ? (
            row.listName !== row.name && (
              <span className="block break-words text-neutral-600">En la tarifa: {row.listName}</span>
            )
          ) : (
            <span className="ml-1 rounded bg-blue-100 px-2 py-0.5 text-blue-900">Nuevo</span>
          )}
          {row.oldSupplier && <span className="block text-neutral-600">Proveedor actual: {row.oldSupplier}</span>}
          {row.note && <span className="block text-neutral-600">{row.note}</span>}
        </th>
      </tr>
      <tr className="align-top text-base">
        <td className="p-1">{row.oldPrice === null ? "–" : showEuros(row.oldPrice)}</td>
        <td className="p-1">
          {row.listPrice.toLocaleString("es-ES", {
            style: "currency",
            currency: "EUR",
            maximumFractionDigits: 4,
          })}
        </td>
        <td className="p-1">{showPercent(row.discount)}</td>
        <td className="p-1 font-semibold">
          {showEuros(net)}
          {change !== null && Math.abs(change) >= 0.05 && (
            <span className={`block text-sm font-normal ${change > 0 ? "text-red-700" : "text-green-800"}`}>
              {change > 0 ? "+" : ""}
              {change.toLocaleString("es-ES", { maximumFractionDigits: 1 })} %
            </span>
          )}
        </td>
      </tr>
      <tr>
        <td colSpan={4} className="px-1 pt-1 pb-3">
          {row.status === "pending" ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onDecide("accept")}
                className="min-h-12 rounded-lg border border-green-800 font-semibold text-green-800 disabled:opacity-50"
              >
                Aceptar
              </button>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onDecide("ignore")}
                className="min-h-12 rounded-lg border border-neutral-400 font-medium disabled:opacity-50"
              >
                Ignorar
              </button>
            </div>
          ) : row.status === "accept" ? (
            <span className="font-semibold text-green-800">✓ Guardado</span>
          ) : (
            <span className="text-neutral-600">Ignorado</span>
          )}
        </td>
      </tr>
    </tbody>
  );
}
