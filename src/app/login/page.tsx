import type { Metadata } from "next";
import { deviceLanguage } from "@/lib/owner-page";
import { ownerTexts } from "@/lib/owner-texts";
import { LoginForm } from "./login-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: ownerTexts(await deviceLanguage()).logIn, robots: { index: false } };
}
export const instant = false;

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  const language = await deviceLanguage();
  const t = ownerTexts(language);
  const problem = error === "enlace" ? t.errLink : error === "cuenta" ? t.errAccount : null;
  return (
    <main lang={language} className="mx-auto w-full max-w-md p-5 pt-12">
      <h1 className="mb-2 text-2xl font-bold">{t.logIn}</h1>
      <p className="mb-6 text-neutral-600">{t.loginIntro}</p>
      {problem && (
        <p role="alert" className="mb-5 rounded-lg bg-red-50 px-4 py-3 text-red-800">
          {problem}
        </p>
      )}
      <LoginForm t={t} />
    </main>
  );
}
