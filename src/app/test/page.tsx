import { Suspense } from "react";
import { connection } from "next/server";
import { supabase } from "@/lib/supabase";

export default function TestPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
      <p className="text-sm">Contractor from the database:</p>
      <Suspense fallback={<p>Loading...</p>}>
        <ContractorName />
      </Suspense>
    </main>
  );
}

async function ContractorName() {
  // Ask the database on every visit instead of saving the answer at build time.
  await connection();

  const { data, error } = await supabase
    .from("contractors")
    .select("name")
    .eq("slug", "reformas-demo")
    .maybeSingle();

  if (error) {
    console.error("Could not load the demo contractor:", error);
    return <p role="alert">Could not reach the database.</p>;
  }

  if (!data) {
    return <p role="alert">Demo contractor not found.</p>;
  }

  return <h1 className="text-3xl font-bold break-words">{data.name}</h1>;
}
