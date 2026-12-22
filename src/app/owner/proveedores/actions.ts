"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  checkPath,
  createUpload,
  downloadFile,
  logEvents,
  OwnerError,
  runForOwner,
} from "@/lib/owner-action";
import { loadPriceBook } from "@/lib/price-book";
import { netCents, sameText, validPriceDate } from "@/lib/prices";
import { readPriceListPart } from "@/lib/read-price-list";
import { getOwnerContractor } from "@/lib/owner-auth";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getSupplier } from "@/lib/suppliers";

const BUCKET = "price-lists";

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null);

const supplierSchema = z.object({
  name: z.string().trim().min(1, "Escribe el nombre del proveedor.").max(120),
  trade: optional(80),
  contact: optional(120),
  phone: optional(40),
  email: optional(200).refine((value) => !value || z.email().safeParse(value).success, {
    message: "El email no es válido.",
  }),
  // Only web addresses, because this becomes a link.
  website: optional(500)
    .transform((value) => (value && !/^[a-z][a-z0-9+.-]*:/i.test(value) ? `https://${value}` : value))
    .refine((value) => !value || (/^https?:\/\//i.test(value) && URL.canParse(value)), {
      message: "La web no es válida.",
    }),
  account_number: optional(80),
  discount_percent: z.coerce
    .number("El descuento no es válido.")
    .min(0, "El descuento debe estar entre 0 y 100.")
    .max(100, "El descuento debe estar entre 0 y 100."),
  notes: optional(2000),
});

export async function saveSupplier(id: string | null, values: Record<string, string>) {
  return runForOwner(async () => {
    const contractor = await getOwnerContractor();
    const parsed = supplierSchema.safeParse(values);
    if (!parsed.success) throw new OwnerError(parsed.error.issues[0].message);
    const supplier = {
      ...parsed.data,
      discount_percent: Number(parsed.data.discount_percent.toFixed(2)),
    };

    const before = id ? await getSupplier(contractor.id, id) : null;
    if (id && !before) throw new OwnerError("No se ha encontrado el proveedor.");

    const table = supabaseAdmin().from("suppliers");
    const { data, error } = await (before
      ? table.update(supplier).eq("id", before.id).eq("contractor_id", contractor.id)
      : table.insert({ ...supplier, contractor_id: contractor.id })
    )
      .select("id")
      .single();
    if (error) throw error;

    // The log names what changed, without copying phone numbers or emails into it.
    const fields = Object.keys(supplier) as (keyof typeof supplier)[];
    const changed = fields.filter((field) => supplier[field] !== (before?.[field] ?? null));
    if (!before || changed.length) {
      await logEvents(contractor.id, [
        {
          type: before ? "supplier_updated" : "supplier_added",
          details: {
            supplier_id: data.id,
            name: supplier.name,
            changed_fields: changed,
            old_discount_percent: before?.discount_percent ?? null,
            new_discount_percent: supplier.discount_percent,
          },
        },
      ]);
    }
    revalidatePath("/owner", "layout");
    return data.id as string;
  });
}

export async function startPriceListUpload(extension: string) {
  return runForOwner(async () => {
    const type = z.enum(["pdf", "csv", "xlsx"]).parse(extension);
    return createUpload(BUCKET, (await getOwnerContractor()).id, type);
  });
}

export type PriceRow = {
  itemId: string | null; // the price book item it updates, or null for a new item
  name: string;
  listName: string; // as written in the price list
  unit: string;
  listPrice: number;
  discount: number;
  oldPrice: number | null;
  oldSupplier: string | null;
  note: string | null;
};

// Reads one part of the file. Nothing is saved here, only suggested.
export async function readPriceList(supplierId: string, path: string, part: number) {
  return runForOwner(async () => {
    const contractor = await getOwnerContractor();
    const supplier = await getSupplier(contractor.id, supplierId);
    if (!supplier) throw new OwnerError("No se ha encontrado el proveedor.");
    const extension = checkPath(path, contractor.id);
    const partNumber = z.number().int().min(0).max(100).parse(part);

    const [bytes, items] = await Promise.all([
      downloadFile(BUCKET, path),
      loadPriceBook(contractor.id),
    ]);
    const { parts, data } = await readPriceListPart(bytes, extension, partNumber, items);
    if (partNumber === 0 && !data.is_price_list) {
      throw new OwnerError("Este archivo no parece una tarifa de precios.");
    }

    const rows: PriceRow[] = data.rows
      .filter((row) => row.list_price > 0 && row.list_name.trim())
      .map((row) => {
        const item = row.match === null ? undefined : items[row.match - 1];
        const ownDiscount = row.discount_percent;
        return {
          itemId: item?.id ?? null,
          name: (item?.name ?? (row.name.trim() || row.list_name)).slice(0, 200),
          listName: row.list_name,
          unit: item?.unit ?? (row.unit.trim() || "ud").slice(0, 40),
          listPrice: Number(row.list_price.toFixed(4)),
          discount:
            ownDiscount !== null && ownDiscount >= 0 && ownDiscount <= 100
              ? Number(ownDiscount.toFixed(2))
              : supplier.discount_percent,
          oldPrice: item?.unit_price ?? null,
          oldSupplier: item?.supplier_name ?? null,
          note: row.note,
        };
      });
    return { parts, listDate: validPriceDate(data.list_date), rows };
  });
}

const acceptedRows = z
  .array(
    z.object({
      itemId: z.uuid().nullable(),
      name: z.string().trim().min(1).max(200),
      unit: z.string().trim().min(1).max(40),
      listPrice: z.number().positive().max(1_000_000),
      discount: z.number().min(0).max(100),
    }),
  )
  .min(1)
  .max(500);

// The owner's click. This is the only place that saves prices.
export async function decidePrices(
  decision: "accept" | "ignore",
  supplierId: string,
  path: string,
  listDate: string,
  input: z.input<typeof acceptedRows>,
) {
  return runForOwner(async () => {
    const contractor = await getOwnerContractor();
    checkPath(path, contractor.id);
    const supplier = await getSupplier(contractor.id, supplierId);
    if (!supplier) throw new OwnerError("No se ha encontrado el proveedor.");
    // Drop any extra fields the browser sent.
    const rows = acceptedRows.parse(input);

    if (z.enum(["accept", "ignore"]).parse(decision) === "ignore") {
      await logEvents(
        contractor.id,
        rows.map((row) => ({
          type: "price_ignored",
          details: { ...row, supplier_id: supplier.id, source_file: path },
        })),
      );
      return null;
    }

    const price_date = validPriceDate(listDate);
    if (!price_date) throw new OwnerError("Revisa la fecha de la tarifa.");

    const items = await loadPriceBook(contractor.id);
    const imported_at = new Date().toISOString();
    const saved = new Map<string, Record<string, unknown>>();
    const events = rows.map((row) => {
      // A new item with the same name and unit as an old one updates it, so
      // pressing twice never creates duplicates.
      const item = row.itemId
        ? items.find(({ id }) => id === row.itemId)
        : items.find(({ name, unit }) => sameText(name, row.name) && sameText(unit, row.unit));
      if (row.itemId && !item) throw new OwnerError(`${row.name} ya no está en tus precios.`);

      const cents = netCents(row.listPrice, row.discount);
      if (cents < 1) throw new OwnerError(`El precio neto de ${row.name} es menor de un céntimo.`);

      const id = item?.id ?? randomUUID();
      const name = item?.name ?? row.name;
      const unit = item?.unit ?? row.unit;
      const values = {
        unit_price: cents / 100,
        list_price: row.listPrice,
        discount_percent: row.discount,
        price_date,
        supplier_id: supplier.id,
      };
      if (saved.has(id)) throw new OwnerError(`${name} aparece dos veces. Acepta solo una de las filas.`);
      saved.set(id, {
        id,
        contractor_id: contractor.id,
        name,
        unit,
        ...values,
        source: "price_list",
        imported_at,
        source_file: path,
      });
      return {
        type: item ? "price_updated" : "price_added",
        details: { item_id: id, name, unit, old_price: item?.unit_price ?? null, ...values, source_file: path },
      };
    });

    const { error } = await supabaseAdmin().from("price_book_items").upsert([...saved.values()]);
    if (error) throw error;
    await logEvents(contractor.id, events);
    revalidatePath("/owner/precios");
    return null;
  });
}
