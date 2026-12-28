"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { decideSuggestion } from "@/lib/improvements";
import { OwnerError, runForOwner } from "@/lib/owner-action";
import { getOwnerContractor } from "@/lib/owner-auth";
import { ownerTexts } from "@/lib/owner-texts";

export async function decide(serviceId: string, seen: number, approve: boolean) {
  return runForOwner(async () => {
    const contractor = await getOwnerContractor();
    const done = await decideSuggestion(
      contractor.id,
      z.uuid().parse(serviceId),
      z.number().parse(seen),
      z.boolean().parse(approve),
    );
    if (!done) throw new OwnerError(ownerTexts(contractor.owner_language).errGone);
    revalidatePath("/owner", "layout");
    return null;
  });
}
