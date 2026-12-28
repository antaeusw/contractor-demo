-- Step 12b: why quotes are lost, how long jobs really took, and what to change.
begin;

alter table public.quotes
  add column lost_reason text check (lost_reason in ('price', 'timing', 'other_company', 'other'));

-- Suggestions only look at quotes sent after the owner last decided about the hours.
alter table public.service_templates add column hours_reviewed_at timestamptz;

-- A finished job: labour hours without setup and clean-up, beside the quoted ones.
create table public.job_results (
  enquiry_id uuid primary key references public.enquiries (id) on delete cascade,
  quote_id uuid not null references public.quotes (id) on delete cascade,
  service_template_id uuid references public.service_templates (id) on delete set null,
  quoted_hours numeric(10,2) not null check (quoted_hours >= 0),
  actual_hours numeric(10,2) check (actual_hours >= 0), -- null: the owner did not say
  extra_materials text[] not null default '{}',
  confirmed_at timestamptz, -- null: waits for the owner
  created_at timestamptz not null default now(),
  check (confirmed_at is null or actual_hours is not null)
);
create index on public.job_results (service_template_id);
alter table public.job_results enable row level security;
revoke all on public.job_results from anon, authenticated;
grant all on public.job_results to service_role;

-- The customer said no, or the quote ran out. False if it is no longer open.
create function public.lose_quote(p_quote uuid, p_contractor uuid, p_reason text)
returns boolean
language plpgsql set search_path = '' as $$
declare
  enquiry uuid;
  too_late boolean;
begin
  select e.id, coalesce(q.valid_until < (now() at time zone 'Europe/Madrid')::date, false) into enquiry, too_late
  from public.quotes q join public.enquiries e on e.id = q.enquiry_id
  where q.id = p_quote and q.status = 'sent' and e.contractor_id = p_contractor and e.status = 'quote_sent'
  for update;
  if not found then return false; end if;

  update public.quotes
  set status = case when too_late then 'expired' else 'declined' end, lost_reason = p_reason
  where id = p_quote;
  update public.enquiries set status = 'closed' where id = enquiry;
  insert into public.events (contractor_id, enquiry_id, actor, type, details)
  values (p_contractor, enquiry, 'owner', 'quote_lost',
    jsonb_build_object('quote_id', p_quote, 'reason', p_reason, 'expired', too_late));
  return true;
end $$;
revoke all on function public.lose_quote(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.lose_quote(uuid, uuid, text) to service_role;

commit;
