import type { Metadata } from "next";
import { requireOwner } from "@/lib/owner-auth";
import { SupplierForm } from "../supplier-form";

export const metadata: Metadata = { title: "Nuevo proveedor", robots: { index: false } };
export const instant = false;

export default async function NewSupplierPage() {
  await requireOwner();
  return (
    <main className="mx-auto w-full max-w-2xl p-5 pb-16">
      <h1 className="mb-5 text-2xl font-bold">Nuevo proveedor</h1>
      <SupplierForm />
    </main>
  );
}
