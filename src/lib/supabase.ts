import { createClient } from "@supabase/supabase-js";

// Next.js only fills these in when each name is written out in full.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error(
    "Supabase settings are missing. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local (or to Vercel settings).",
  );
}

// Uses the public key, so it can only do what the row level security rules allow.
export const supabase = createClient(url, key);
