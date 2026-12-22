import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";

// Supabase client that keeps the owner's login in cookies. The browser's own
// code cannot read these cookies: only the server uses them.
export function sessionClient(cookies: CookieMethodsServer) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase settings are missing");
  return createServerClient(url, key, {
    cookies,
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.VERCEL === "1" },
  });
}
