import type { Metadata } from "next";
import { requireOwner } from "@/lib/owner-auth";
import { ImportQuotes } from "./import-quotes";

export const metadata: Metadata = {
  title: "Importar presupuestos",
  robots: { index: false },
};
export const instant = false;
// Reading a long PDF can take a few minutes.
export const maxDuration = 300;

export default async function ImportPage() {
  await requireOwner();
  return (
    <main className="mx-auto w-full max-w-md p-5 pb-16">
      <h1 className="mb-2 text-2xl font-bold">Importar presupuestos</h1>
      <p className="mb-6">
        Sube de 1 a 10 presupuestos antiguos. Leeremos tus precios y tiempos, y tú decides qué
        guardar.
      </p>
      <ImportQuotes />
    </main>
  );
}
