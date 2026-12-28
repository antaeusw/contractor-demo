import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerTexts } from "@/lib/owner-texts";
import { ImportQuotes } from "./import-quotes";
import { ownerMetadata } from "@/lib/owner-page";

export const generateMetadata = ownerMetadata("importTitle");
export const instant = false;
// Reading a long PDF can take a few minutes.
export const maxDuration = 300;

export default async function ImportPage() {
  const { owner_language } = await getOwnerContractor();
  const t = ownerTexts(owner_language);
  return (
    <main className="mx-auto w-full max-w-md p-5 pb-16">
      <h1 className="mb-2 text-2xl font-bold">{t.importTitle}</h1>
      <p className="mb-6">
        {t.importIntro}
      </p>
      <ImportQuotes t={t} language={owner_language} />
    </main>
  );
}
