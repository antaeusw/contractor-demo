import "server-only";
import { createClient } from "@supabase/supabase-js";
import { DEMO_SLUG } from "./contractor";

// Uses the secret key, which skips every row level security rule. Server only:
// "server-only" makes the build fail if a browser file ever imports this.
export function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("SUPABASE_SECRET_KEY is missing");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// The owner's contractor, with the private pricing columns.
export async function getOwnerContractor() {
  const { data, error } = await supabaseAdmin()
    .from("contractors")
    .select(
      "id, hourly_rate, ohp_percent, materials_handling_percent, default_iva_percent, typical_inclusions, typical_exclusions, setting_sources",
    )
    .eq("slug", DEMO_SLUG)
    .single();
  if (error) throw error;
  return data;
}
