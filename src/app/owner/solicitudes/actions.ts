"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { mediaType } from "@/lib/enquiry";
import { OwnerError, runForOwner } from "@/lib/owner-action";
import { getOwnerContractor } from "@/lib/owner-auth";
import { replyToCustomer } from "@/lib/owner-reply";
import { ownerTexts } from "@/lib/owner-texts";
import { processEnquiry } from "@/lib/process-enquiry";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { transcribe } from "@/lib/transcribe";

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

async function ownFolder(enquiryId: string) {
  const contractor = await getOwnerContractor();
  const t = ownerTexts(contractor.owner_language);
  const { data, error } = await supabaseAdmin()
    .from("enquiries")
    .select("id")
    .eq("id", z.uuid().parse(enquiryId))
    .eq("contractor_id", contractor.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new OwnerError(t.errGone);
  return { contractor, t, folder: `${contractor.id}/${data.id}` };
}

export async function startVoiceReply(enquiryId: string, extension: string) {
  return runForOwner(async () => {
    const { folder } = await ownFolder(enquiryId);
    const contentType = mediaType("voice", z.string().max(10).parse(extension));
    if (!contentType) throw new Error("Invalid file type");
    const { data, error } = await supabaseAdmin()
      .storage.from("enquiry-media")
      .createSignedUploadUrl(`${folder}/reply-${randomUUID()}.${extension}`);
    if (error) throw error;
    return { path: data.path, token: data.token, contentType };
  });
}

// Speech to text. The recording is deleted: only the text the owner sends is kept.
export async function writeOutVoice(enquiryId: string, path: string) {
  return runForOwner(async () => {
    const { t, folder } = await ownFolder(enquiryId);
    const name = path.startsWith(`${folder}/`) ? path.slice(folder.length + 1) : "";
    if (!/^reply-[0-9a-f-]{36}\.[a-z0-9]+$/.test(name)) throw new Error("Invalid file path");
    const files = supabaseAdmin().storage.from("enquiry-media");
    try {
      const { data, error } = await files.download(path);
      if (error) throw error;
      const text = await transcribe(data, name.split(".").pop()!, []);
      if (!text) throw new OwnerError(t.errEmpty);
      return text;
    } finally {
      const { error } = await files.remove([path]);
      if (error) console.error("Could not delete a recording:", error);
    }
  });
}

export async function sendOwnerReply(enquiryId: string, input: string) {
  return runForOwner(async () => {
    const contractor = await getOwnerContractor();
    const t = ownerTexts(contractor.owner_language);
    const text = z.string().trim().max(4000).parse(input);
    if (!text) throw new OwnerError(t.errEmpty);
    if (!(await replyToCustomer(contractor, z.uuid().parse(enquiryId), text))) throw new OwnerError(t.errGone);
    revalidatePath("/owner", "layout");
    return null;
  });
}
