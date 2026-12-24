import type { Metadata } from "next";
import { OwnerNav } from "@/app/owner/owner-nav";
import { getOwnerContractor } from "@/lib/owner-auth";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Ajustes", robots: { index: false } };

// Always load the latest saved values before showing the form.
export const instant = false;
// Changing the owner's language translates the recent requests again.
export const maxDuration = 300;

export default async function SettingsPage() {
  // Only the brand goes to the browser, not the rates.
  const { name, slug, logo_url, primary_colour, secondary_colour, languages, owner_language } =
    await getOwnerContractor();

  return (
    <>
      <OwnerNav />
      <main className="mx-auto w-full max-w-md p-5 pb-12">
        <h1 className="mb-6 text-2xl font-bold">Ajustes</h1>
        <SettingsForm
          contractor={{ name, slug, logo_url, primary_colour, secondary_colour, languages, owner_language }}
        />
      </main>
    </>
  );
}
