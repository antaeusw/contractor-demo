"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { OwnerError, runForOwner } from "@/lib/owner-action";
import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerTexts } from "@/lib/owner-texts";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { spanishTime } from "@/lib/visit";

const timesSchema = z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)).min(2).max(3);

export async function offerVisit(enquiryId: string, kind: string, times: string[]) {
  return runForOwner(async () => {
    const contractor = await getOwnerContractor();
    const t = ownerTexts(contractor.owner_language);
    const parsed = timesSchema.safeParse([...new Set(times)].sort());
    if (!parsed.success) throw new OwnerError(t.errTimes);
    const slots = parsed.data.map(spanishTime);
    if (slots.some((slot) => !(slot.getTime() > Date.now()))) throw new OwnerError(t.errTimes);

    const { data, error } = await supabaseAdmin().rpc("offer_visit", {
      p_enquiry: z.uuid().parse(enquiryId),
      p_contractor: contractor.id,
      p_kind: z.enum(["visit", "video"]).parse(kind),
      p_slots: slots.map((slot) => slot.toISOString()),
    });
    if (error) throw error;
    if (data !== true) throw new OwnerError(t.errGone);
    revalidatePath("/owner", "layout");
    return null;
  });
}
