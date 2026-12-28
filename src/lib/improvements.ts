import "server-only";
import { supabaseAdmin } from "./supabase-admin";

const MIN_JOBS = 3;
const MAX_JOBS = 10; // the newest ones
const MIN_DIFFERENCE = 0.1; // smaller than 10% is not worth asking

export type Suggestion = {
  serviceId: string;
  name: Record<string, string>;
  unit: string;
  jobs: number;
  actual: number; // average labour hours per job
  quoted: number;
  before: number; // hours per unit
  after: number;
};

// Compares finished jobs with their quotes. Suggests only: nothing changes by itself.
export async function loadSuggestions(contractorId: string): Promise<Suggestion[]> {
  const { data, error } = await supabaseAdmin()
    .from("service_templates")
    .select(
      "id, name, unit, labour_hours_per_unit, hours_reviewed_at, job_results(quoted_hours, actual_hours, confirmed_at, quotes(sent_at))",
    )
    .eq("contractor_id", contractorId)
    .not("job_results.confirmed_at", "is", null)
    .order("created_at");
  if (error) throw error;

  return data.flatMap((service) => {
    const jobs = service.job_results
      .filter(({ quoted_hours, quotes }) => {
        const { sent_at } = quotes as unknown as { sent_at: string };
        return quoted_hours > 0 && (!service.hours_reviewed_at || sent_at > service.hours_reviewed_at);
      })
      .sort((a, b) => b.confirmed_at.localeCompare(a.confirmed_at))
      .slice(0, MAX_JOBS);
    if (jobs.length < MIN_JOBS) return [];
    const total = (key: "quoted_hours" | "actual_hours") => jobs.reduce((sum, job) => sum + job[key], 0);
    const ratio = total("actual_hours") / total("quoted_hours");
    const before = service.labour_hours_per_unit as number;
    const after = Number((before * ratio).toFixed(4));
    if (Math.abs(ratio - 1) < MIN_DIFFERENCE || after <= 0) return [];
    return [
      {
        serviceId: service.id,
        name: service.name,
        unit: service.unit,
        jobs: jobs.length,
        actual: total("actual_hours") / jobs.length,
        quoted: total("quoted_hours") / jobs.length,
        before,
        after,
      },
    ];
  });
}

// The owner's decision. The numbers must still be the ones they saw. False if not.
export async function decideSuggestion(contractorId: string, serviceId: string, seen: number, approve: boolean) {
  const suggestion = (await loadSuggestions(contractorId)).find((item) => item.serviceId === serviceId);
  if (!suggestion || suggestion.after !== seen) return false;
  const db = supabaseAdmin();
  const { data, error } = await db
    .from("service_templates")
    .update({
      hours_reviewed_at: new Date().toISOString(),
      ...(approve && { labour_hours_per_unit: suggestion.after }),
    })
    .eq("id", serviceId)
    .eq("contractor_id", contractorId)
    .eq("labour_hours_per_unit", suggestion.before)
    .select("id");
  if (error) throw error;
  if (!data.length) return false;
  const logged = await db.from("events").insert({
    contractor_id: contractorId,
    actor: "owner",
    type: approve ? "suggestion_approved" : "suggestion_rejected",
    details: { service_id: serviceId, before: suggestion.before, after: suggestion.after, jobs: suggestion.jobs },
  });
  if (logged.error) throw logged.error;
  return true;
}
