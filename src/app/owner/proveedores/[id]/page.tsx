import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/owner-auth";
import { getOwnerContractor } from "@/lib/supabase-admin";
import { getSupplier } from "@/lib/suppliers";
import { PriceListImport } from "../price-list-import";
import { SupplierForm } from "../supplier-form";

export const metadata: Metadata = { title: "Proveedor", robots: { index: false } };
export const instant = false;
// Reading a long price list can take a few minutes.
export const maxDuration = 300;

export default async function SupplierPage({ params }: PageProps<"/owner/proveedores/[id]">) {
  await requireOwner();
  const supplier = await getSupplier((await getOwnerContractor()).id, (await params).id);
  if (!supplier) notFound();

  return (
    <main className="mx-auto w-full max-w-2xl p-5 pb-16">
      <h1 className="mb-5 text-2xl font-bold break-words">{supplier.name}</h1>
      <PriceListImport supplierId={supplier.id} />
      <h2 className="mt-10 mb-4 text-xl font-bold">Datos del proveedor</h2>
      <SupplierForm supplier={supplier} />
    </main>
  );
}
