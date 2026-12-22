import "server-only";
import { createClient } from "@supabase/supabase-js";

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
