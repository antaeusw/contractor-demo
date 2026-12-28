import type { Metadata } from "next";
import { OwnerNav } from "@/app/owner/owner-nav";
import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerTexts } from "@/lib/owner-texts";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { AutoSend } from "./auto-send";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Ajustes", robots: { index: false } };

// Always load the latest saved values before showing the form.
export const instant = false;
// Changing the owner's language translates the recent requests again.
export const maxDuration = 300;

export default async function SettingsPage() {
  // Only the brand goes to the browser, not the rates.
  const { id, name, slug, logo_url, primary_colour, secondary_colour, languages, owner_language } =
    await getOwnerContractor();
  const services = await supabaseAdmin()
    .from("service_templates")
    .select("id, name, auto_send_estimates")
    .eq("contractor_id", id)
    .order("created_at");
  if (services.error) throw services.error;

  return (
    <>
      <OwnerNav />
      <main className="mx-auto w-full max-w-md p-5 pb-12">
        <h1 className="mb-6 text-2xl font-bold">Ajustes</h1>
        <SettingsForm
          contractor={{ name, slug, logo_url, primary_colour, secondary_colour, languages, owner_language }}
        />
        <AutoSend
          t={ownerTexts(owner_language)}
          services={services.data.map((service) => ({
            id: service.id,
            name: service.name[owner_language] ?? service.name.es,
            on: service.auto_send_estimates,
          }))}
        />
      </main>
    </>
  );
}
