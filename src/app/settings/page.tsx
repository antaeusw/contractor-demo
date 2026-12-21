import type { Metadata } from "next";
import { connection } from "next/server";
import { DEMO_SLUG, getContractor } from "@/lib/contractor";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Ajustes" };

// Always load the latest saved values before showing the form.
export const instant = false;

export default async function SettingsPage() {
  await connection();
  const contractor = await getContractor(DEMO_SLUG);

  return (
    <main className="mx-auto w-full max-w-md p-5 pb-12">
      <h1 className="mb-6 text-2xl font-bold">Ajustes</h1>
      {contractor ? (
        <SettingsForm contractor={contractor} />
      ) : (
        <p role="alert">No se ha encontrado la empresa.</p>
      )}
    </main>
  );
}
