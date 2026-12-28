"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { LANGUAGE_CODES } from "@/lib/contractor";
import { logEvents, OwnerError, runForOwner } from "@/lib/owner-action";
import { getOwnerContractor } from "@/lib/owner-auth";
import { rememberLanguage } from "@/lib/owner-page";
import { translateAgain } from "@/lib/process-enquiry";
import { supabaseAdmin } from "@/lib/supabase-admin";

const colour = z.string().regex(/^#[0-9a-f]{6}$/i);
const settingsSchema = z.object({
  name: z.string().trim().min(1, "errCompany").max(60),
  primary_colour: colour,
  secondary_colour: colour,
  languages: z.array(z.enum(LANGUAGE_CODES)).min(1, "errLanguages"),
  owner_language: z.enum(LANGUAGE_CODES),
});

// A one-time link, so only the signed-in owner can add a logo.
export async function startLogoUpload() {
  return runForOwner(async () => {
    const { slug } = await getOwnerContractor();
    const { data, error } = await supabaseAdmin()
      .storage.from("logos")
      .createSignedUploadUrl(`${slug}/${Date.now()}.png`);
    if (error) throw error;
    return { path: data.path, token: data.token, contentType: "image/png" };
  });
}

export async function saveSettings(input: z.input<typeof settingsSchema>, logoPath: string | null) {
  return runForOwner(async () => {
    const contractor = await getOwnerContractor();
    const parsed = settingsSchema.safeParse(input);
    if (!parsed.success) throw new OwnerError(parsed.error.issues[0].message);

    let logo_url = contractor.logo_url as string | null;
    if (logoPath !== null) {
      const [folder, file, ...rest] = String(logoPath).split("/");
      if (folder !== contractor.slug || !/^\d+\.png$/.test(file ?? "") || rest.length) {
        throw new Error("Invalid logo path");
      }
      logo_url = supabaseAdmin().storage.from("logos").getPublicUrl(logoPath).data.publicUrl;
    }

    const values = { ...parsed.data, languages: [...new Set(parsed.data.languages)], logo_url };
    const { error } = await supabaseAdmin().from("contractors").update(values).eq("id", contractor.id);
    if (error) throw error;
    await logEvents(contractor.id, [{ type: "settings_updated", details: values }]);
    await rememberLanguage(values.owner_language);
    revalidatePath("/", "layout");
    if (values.owner_language !== contractor.owner_language) after(() => translateAgain(contractor.id));
    return logo_url;
  });
}

// Off by default: the owner may let one service send its estimates without review.
export async function setAutoSend(serviceId: string, on: boolean) {
  return runForOwner(async () => {
    const contractor = await getOwnerContractor();
    const { data, error } = await supabaseAdmin()
      .from("service_templates")
      .update({ auto_send_estimates: z.boolean().parse(on) })
      .eq("id", z.uuid().parse(serviceId))
      .eq("contractor_id", contractor.id)
      .select("id")
      .single();
    if (error) throw error;
    await logEvents(contractor.id, [{ type: "auto_send_changed", details: { service_id: data.id, on } }]);
    revalidatePath("/settings");
    return null;
  });
}
