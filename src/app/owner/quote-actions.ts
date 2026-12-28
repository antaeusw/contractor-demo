"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { OwnerError, runForOwner } from "@/lib/owner-action";
import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerTexts } from "@/lib/owner-texts";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function loseQuote(quoteId: string, reason: string) {
  return runForOwner(async () => {
    const contractor = await getOwnerContractor();
    const { data, error } = await supabaseAdmin().rpc("lose_quote", {
      p_quote: z.uuid().parse(quoteId),
      p_contractor: contractor.id,
      p_reason: z.enum(["price", "timing", "other_company", "other"]).parse(reason),
    });
    if (error) throw error;
    if (data !== true) throw new OwnerError(ownerTexts(contractor.owner_language).errGone);
    revalidatePath("/owner", "layout");
    return null;
  });
}
