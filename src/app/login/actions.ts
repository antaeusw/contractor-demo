"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ownerSession } from "@/lib/owner-auth";

export async function sendLink(email: string) {
  const parsed = z.email().max(200).safeParse(typeof email === "string" ? email.trim() : "");
  if (!parsed.success) return { ok: false, message: "Escribe un email válido." };

  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host");
  const local = /^localhost(:|$)/.test(host ?? "");
  const { error } = await (await ownerSession()).auth.signInWithOtp({
    email: parsed.data,
    options: {
      shouldCreateUser: false,
      // Supabase only accepts the addresses in its Redirect URLs list.
      emailRedirectTo: `${local ? "http" : "https"}://${host}/auth/confirm`,
    },
  });
  if (error) console.error("Login link not sent:", error.code, error.message);
  if (error?.status === 429) {
    return { ok: false, message: "Has pedido demasiados enlaces. Espera una hora y prueba de nuevo." };
  }
  if (error && (error.status ?? 500) >= 500) {
    return { ok: false, message: "No se ha podido enviar el email. Inténtalo más tarde." };
  }
  // The same answer for unknown emails, so nobody can find out who has a login.
  return {
    ok: true,
    message: "Si este email tiene acceso, recibirás un enlace en unos minutos. Mira también en spam.",
  };
}

// The email link opens a page with a button that calls this. The button keeps
// email scanners, which open every link, from using it up.
export async function confirmLink(form: FormData) {
  const tokenHash = String(form.get("token_hash") ?? "");
  const code = String(form.get("code") ?? "");
  const { auth } = await ownerSession();
  const { error } = tokenHash
    ? await auth.verifyOtp({ type: "email", token_hash: tokenHash })
    : await auth.exchangeCodeForSession(code);
  if (error) {
    console.error("Login link refused:", error.code, error.message);
    redirect("/login?error=enlace");
  }
  redirect("/owner/solicitudes");
}

export async function signOut() {
  await (await ownerSession()).auth.signOut({ scope: "local" });
  redirect("/login");
}
