import { notFound } from "next/navigation";
import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerTexts } from "@/lib/owner-texts";
import { getSupplier } from "@/lib/suppliers";
import { PriceListImport } from "../price-list-import";
import { SupplierForm } from "../supplier-form";
import { ownerMetadata } from "@/lib/owner-page";

export const generateMetadata = ownerMetadata("supplierTitle");
export const instant = false;
// Reading a long price list can take a few minutes.
export const maxDuration = 300;

export default async function SupplierPage({ params }: PageProps<"/owner/proveedores/[id]">) {
  const contractor = await getOwnerContractor();
  const t = ownerTexts(contractor.owner_language);
  const supplier = await getSupplier(contractor.id, (await params).id);
  if (!supplier) notFound();

  return (
    <main className="mx-auto w-full max-w-2xl p-5 pb-16">
      <h1 className="mb-5 text-2xl font-bold break-words">{supplier.name}</h1>
      <PriceListImport t={t} supplierId={supplier.id} />
      <h2 className="mt-10 mb-4 text-xl font-bold">{t.supplierDetails}</h2>
      <SupplierForm t={t} supplier={supplier} />
    </main>
  );
}
