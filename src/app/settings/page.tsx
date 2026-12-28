import { OwnerNav } from "@/app/owner/owner-nav";
import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerMetadata } from "@/lib/owner-page";
import { ownerTexts } from "@/lib/owner-texts";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { AutoSend } from "./auto-send";
import { SettingsForm } from "./settings-form";

export const generateMetadata = ownerMetadata("settings");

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
  const t = ownerTexts(owner_language);

  return (
    <div lang={owner_language} className="contents">
      <OwnerNav />
      <main className="mx-auto w-full max-w-md p-5 pb-12">
        <h1 className="mb-6 text-2xl font-bold">{t.settings}</h1>
        <SettingsForm
          t={t}
          contractor={{ name, slug, logo_url, primary_colour, secondary_colour, languages, owner_language }}
        />
        <AutoSend
          t={t}
          services={services.data.map((service) => ({
            id: service.id,
            name: service.name[owner_language] ?? service.name.es,
            on: service.auto_send_estimates,
          }))}
        />
      </main>
    </div>
  );
}
