import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { confirmLink } from "@/app/login/actions";
import { deviceLanguage } from "@/lib/owner-page";
import { ownerTexts } from "@/lib/owner-texts";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: ownerTexts(await deviceLanguage()).logIn,
    robots: { index: false },
    referrer: "no-referrer",
  };
}
export const instant = false;

export default async function ConfirmPage({ searchParams }: PageProps<"/auth/confirm">) {
  const { token_hash, code } = await searchParams;
  const name = typeof token_hash === "string" ? "token_hash" : "code";
  const value = name === "code" ? code : token_hash;
  if (typeof value !== "string" || !value) redirect("/login?error=enlace");

  const language = await deviceLanguage();
  const t = ownerTexts(language);
  return (
    <main lang={language} className="mx-auto w-full max-w-md p-5 pt-12">
      <h1 className="mb-6 text-2xl font-bold">{t.confirmYou}</h1>
      <form action={confirmLink}>
        <input type="hidden" name={name} value={value} />
        <button className="w-full rounded-lg bg-neutral-900 px-4 py-4 font-semibold text-white">{t.logIn}</button>
      </form>
    </main>
  );
}
