import type { Metadata } from "next";
import Link from "next/link";
import { requireOwner } from "@/lib/owner-auth";
import { showPercent } from "@/lib/prices";
import { getOwnerContractor } from "@/lib/supabase-admin";
import { listSuppliers } from "@/lib/suppliers";

export const metadata: Metadata = { title: "Proveedores", robots: { index: false } };
export const instant = false;

export default async function SuppliersPage() {
  await requireOwner();
  const suppliers = await listSuppliers((await getOwnerContractor()).id);

  return (
    <main className="mx-auto w-full max-w-2xl p-5 pb-16">
      <div className="mb-5 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Proveedores</h1>
        <Link
          href="/owner/proveedores/nuevo"
          prefetch={false}
          className="flex min-h-12 items-center rounded-lg bg-neutral-900 px-4 font-semibold text-white"
        >
          Añadir
        </Link>
      </div>
      {suppliers.length === 0 && <p>Todavía no tienes proveedores.</p>}
      <ul className="flex flex-col gap-3">
        {suppliers.map((supplier) => (
          <li key={supplier.id}>
            <Link
              href={`/owner/proveedores/${supplier.id}`}
              prefetch={false}
              className="block rounded-xl border border-neutral-300 p-4"
            >
              <span className="block text-lg font-semibold break-words">{supplier.name}</span>
              <span className="block text-neutral-600">
                {[supplier.trade, `Descuento ${showPercent(supplier.discount_percent)}`]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
