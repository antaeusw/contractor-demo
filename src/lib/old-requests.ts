import "server-only";
import { supabaseAdmin } from "./supabase-admin";

const MONTHS = 12;
const BUCKET = "enquiry-media";

type Expired = { id: string; contractor_id: string; customer_id: string; last_contact: string };

// Requests with no accepted quote and no contact for 12 months. Changes nothing.
export async function findOldRequests(): Promise<Expired[]> {
  const before = new Date();
  before.setMonth(before.getMonth() - MONTHS);
  const { data, error } = await supabaseAdmin().rpc("expired_enquiries", { p_before: before.toISOString() });
  if (error) throw error;
  return data;
}

// Deletes the files first, so a failure never leaves files that nothing points to.
export async function deleteOldRequests(requests: Expired[]) {
  const db = supabaseAdmin();
  let deleted = 0;
  for (const { id, contractor_id, customer_id } of requests) {
    try {
      const folder = `${contractor_id}/${id}`;
      const files = await db.storage.from(BUCKET).list(folder, { limit: 1000 });
      if (files.error) throw files.error;
      if (files.data.length) {
        const removed = await db.storage.from(BUCKET).remove(files.data.map(({ name }) => `${folder}/${name}`));
        if (removed.error) throw removed.error;
      }
      // Messages, estimates, quotes and log lines go with the request.
      const request = await db.from("enquiries").delete().eq("id", id);
      if (request.error) throw request.error;
      deleted++;

      // The customer too, unless they have another request.
      const others = await db.from("enquiries").select("id", { count: "exact", head: true }).eq("customer_id", customer_id);
      if (others.error) throw others.error;
      if (others.count === 0) {
        const customer = await db.from("customers").delete().eq("id", customer_id);
        if (customer.error) throw customer.error;
      }
    } catch (error) {
      console.error("Could not delete an old request:", id, error);
    }
  }
  return deleted;
}
