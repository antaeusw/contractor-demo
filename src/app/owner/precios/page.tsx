import type { Metadata } from "next";
import Link from "next/link";
import { requireOwner } from "@/lib/owner-auth";
import { loadPriceBook } from "@/lib/price-book";
import { isOldPrice, showDate, showEuros } from "@/lib/prices";
import { getOwnerContractor } from "@/lib/supabase-admin";

export const metadata: Metadata = { title: "Precios", robots: { index: false } };
export const instant = false;

export default async function PriceBookPage() {
  await requireOwner();
  const items = (await loadPriceBook((await getOwnerContractor()).id)).map((item) => ({
    ...item,
    old: isOldPrice(item.price_date),
  }));
  const oldCount = items.filter((item) => item.old).length;
  // Old prices first, then by name.
  items.sort((a, b) => Number(b.old) - Number(a.old) || a.name.localeCompare(b.name, "es"));

  return (
    <main className="mx-auto w-full max-w-2xl p-5 pb-16">
      <h1 className="mb-2 text-2xl font-bold">Precios</h1>
      <p className="mb-5 text-neutral-600">Precios netos de tus materiales, sin IVA.</p>
      {oldCount > 0 && (
        <p className="mb-5 rounded-lg bg-amber-100 px-4 py-3">
          {oldCount === 1 ? "1 precio tiene" : `${oldCount} precios tienen`} más de 6 meses. Pide una
          tarifa nueva a tu proveedor.
        </p>
      )}
      {items.length === 0 && <p>Todavía no tienes precios.</p>}
      <ul>
        {items.map((item) => (
          <li key={item.id} className="border-t border-neutral-300 py-3">
            <div className="flex justify-between gap-4">
              <span className="min-w-0 font-semibold break-words">{item.name}</span>
              <span className="shrink-0 text-right">
                <span className="font-semibold">{showEuros(item.unit_price)}</span> / {item.unit}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-neutral-600">
              {item.supplier_id ? (
                <Link href={`/owner/proveedores/${item.supplier_id}`} prefetch={false} className="py-1 underline">
                  {item.supplier_name}
                </Link>
              ) : (
                <span className="py-1">Sin proveedor</span>
              )}
              <span className={item.old ? "rounded bg-amber-100 px-2 py-1 font-medium text-amber-950" : "py-1"}>
                {item.old && "Más de 6 meses · "}
                {showDate(item.price_date)}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
