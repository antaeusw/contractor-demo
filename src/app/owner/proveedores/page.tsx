import Link from "next/link";
import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerTexts } from "@/lib/owner-texts";
import { showPercent } from "@/lib/prices";
import { listSuppliers } from "@/lib/suppliers";
import { ownerMetadata } from "@/lib/owner-page";

export const generateMetadata = ownerMetadata("suppliers");
export const instant = false;

export default async function SuppliersPage() {
  const contractor = await getOwnerContractor();
  const t = ownerTexts(contractor.owner_language);
  const suppliers = await listSuppliers(contractor.id);

  return (
    <main className="mx-auto w-full max-w-2xl p-5 pb-16">
      <div className="mb-5 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">{t.suppliers}</h1>
        <Link
          href="/owner/proveedores/nuevo"
          prefetch={false}
          className="flex min-h-12 items-center rounded-lg bg-neutral-900 px-4 font-semibold text-white"
        >
          {t.add}
        </Link>
      </div>
      {suppliers.length === 0 && <p>{t.noSuppliers}</p>}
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
                {[supplier.trade, `${t.discount} ${showPercent(supplier.discount_percent)}`]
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
