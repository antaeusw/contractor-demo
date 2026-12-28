import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerTexts } from "@/lib/owner-texts";
import { SupplierForm } from "../supplier-form";
import { ownerMetadata } from "@/lib/owner-page";

export const generateMetadata = ownerMetadata("newSupplier");
export const instant = false;

export default async function NewSupplierPage() {
  const t = ownerTexts((await getOwnerContractor()).owner_language);
  return (
    <main className="mx-auto w-full max-w-2xl p-5 pb-16">
      <h1 className="mb-5 text-2xl font-bold">{t.newSupplier}</h1>
      <SupplierForm t={t} />
    </main>
  );
}
