import { timingSafeEqual } from "node:crypto";
import { deleteOldRequests, findOldRequests } from "@/lib/old-requests";

export const maxDuration = 300;

// Called by the Vercel schedule with CRON_SECRET. It only lists old requests until
// DELETE_OLD_REQUESTS is "on".
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const found = await findOldRequests();
  const on = process.env.DELETE_OLD_REQUESTS === "on";
  const deleted = on ? await deleteOldRequests(found) : 0;
  return Response.json({
    mode: on ? "delete" : "list only",
    found: found.map(({ id, last_contact }) => ({ id, last_contact })),
    deleted,
  });
}
