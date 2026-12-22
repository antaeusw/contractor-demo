import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Entrar", robots: { index: false } };
export const instant = false;

const ERRORS: Record<string, string> = {
  enlace: "El enlace ha caducado o ya se ha usado. Pide uno nuevo.",
  cuenta: "Este email no tiene acceso a ninguna empresa.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto w-full max-w-md p-5 pt-12">
      <h1 className="mb-2 text-2xl font-bold">Entrar</h1>
      <p className="mb-6 text-neutral-600">Te enviaremos un enlace por email. No necesitas contraseña.</p>
      {typeof error === "string" && ERRORS[error] && (
        <p role="alert" className="mb-5 rounded-lg bg-red-50 px-4 py-3 text-red-800">
          {ERRORS[error]}
        </p>
      )}
      <LoginForm />
    </main>
  );
}
