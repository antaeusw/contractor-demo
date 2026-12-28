import "server-only";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { LANGUAGE_CODES, type Language } from "./contractor";
import { getOwnerContractor } from "./owner-auth";
import { ownerTexts, type OwnerTexts } from "./owner-texts";

// The tab title in the owner's language.
export const ownerMetadata = (key: keyof OwnerTexts) => async (): Promise<Metadata> => ({
  title: ownerTexts((await getOwnerContractor()).owner_language)[key],
  robots: { index: false },
  referrer: "no-referrer",
});

// Before signing in we do not know who the owner is, so this device remembers
// their language. Spanish until then.
const COOKIE = "owner_language";

export async function rememberLanguage(language: string) {
  (await cookies()).set(COOKIE, language, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function deviceLanguage(): Promise<Language> {
  const saved = (await cookies()).get(COOKIE)?.value;
  return LANGUAGE_CODES.find((code) => code === saved) ?? "es";
}
