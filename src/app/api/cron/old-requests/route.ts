import { timingSafeEqual } from "node:crypto";
import { deleteOldRequests, findOldRequests } from "@/lib/old-requests";

export const maxDuration = 300;

// Called every night by the Vercel schedule (vercel.json), which sends CRON_SECRET.
// Deletes requests as promised in the privacy note.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const wanted = Buffer.from(`Bearer ${secret}`);
  if (!secret || given.length !== wanted.length || !timingSafeEqual(given, wanted)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const found = await findOldRequests();
  const deleted = await deleteOldRequests(found);
  // A failed one makes the run show as an error in Vercel. It is tried again the next night.
  return Response.json({ found: found.length, deleted }, { status: deleted === found.length ? 200 : 500 });
}
