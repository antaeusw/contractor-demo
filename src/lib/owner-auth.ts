import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { sessionClient } from "./auth-session";
import { supabaseAdmin } from "./supabase-admin";

export async function ownerSession() {
  const store = await cookies();
  return sessionClient({
    getAll: () => store.getAll(),
    setAll: (list) => {
      try {
        for (const { name, value, options } of list) store.set(name, value, options);
      } catch {
        // Pages cannot save cookies. proxy.ts has already renewed the login.
      }
    },
  });
}

// The contractor that belongs to the signed-in owner, with the private pricing
// columns. Anyone else is sent to /login. Every owner page and action uses this.
export const getOwnerContractor = cache(async () => {
  // Never prepare these pages ahead of time: they need a signed-in visitor.
  await connection();
  // getUser() asks Supabase, so a closed or deleted login stops working at once.
  const { data } = await (await ownerSession()).auth.getUser();
  if (!data.user) redirect("/login");

  const { data: contractor, error } = await supabaseAdmin()
    .from("contractors")
    .select(
      "id, name, slug, logo_url, primary_colour, secondary_colour, languages, owner_language, hourly_rate, ohp_percent, materials_handling_percent, default_iva_percent, typical_inclusions, typical_exclusions, setting_sources",
    )
    .eq("owner_id", data.user.id)
    .maybeSingle();
  if (error) throw error;
  if (!contractor) redirect("/login?error=cuenta");
  return contractor;
});

export async function requireOwner() {
  await getOwnerContractor();
}
