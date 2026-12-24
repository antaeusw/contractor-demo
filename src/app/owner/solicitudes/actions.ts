"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { OwnerError, runForOwner } from "@/lib/owner-action";
import { getOwnerContractor } from "@/lib/owner-auth";
import { processEnquiry } from "@/lib/process-enquiry";
import { supabaseAdmin } from "@/lib/supabase-admin";

// Tries again to transcribe and translate a request.
export async function readAgain(enquiryId: string) {
  return runForOwner(async () => {
    const id = z.uuid().parse(enquiryId);
    const db = supabaseAdmin();
    const { data, error } = await db
      .from("enquiries")
      .select("id")
      .eq("id", id)
      .eq("contractor_id", (await getOwnerContractor()).id)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new OwnerError("No se ha encontrado la solicitud.");

    await processEnquiry(id);
    const after = await db.from("enquiries").select("processing").eq("id", id).single();
    if (after.error) throw after.error;
    revalidatePath("/owner/solicitudes");
    if (after.data.processing === "failed") {
      throw new OwnerError("No se ha podido leer todo. Prueba de nuevo más tarde.");
    }
    return null;
  });
}
