-- Step 9: the owner offers times for a visit or video call, the customer picks one.
begin;

create table public.visits (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  kind text not null check (kind in ('visit', 'video')),
  slots timestamptz[] not null check (cardinality(slots) between 2 and 3),
  status text not null default 'offered' check (status in ('offered', 'booked', 'replaced')),
  chosen timestamptz,
  booked_at timestamptz,
  created_at timestamptz not null default now(),
  check (status <> 'booked' or (chosen is not null and booked_at is not null))
);
-- One offer or booking at a time for each request.
create unique index visits_one_open on public.visits (enquiry_id) where status <> 'replaced';
create index on public.visits (enquiry_id);

alter table public.visits enable row level security;
revoke all on public.visits from anon, authenticated;
grant all on public.visits to service_role;

-- New times replace the earlier offer or booking. False if the request is no longer open.
create function public.offer_visit(p_enquiry uuid, p_contractor uuid, p_kind text, p_slots timestamptz[])
returns boolean
language plpgsql set search_path = '' as $$
declare
  current_status text;
begin
  select status into current_status from public.enquiries
  where id = p_enquiry and contractor_id = p_contractor
    and status in ('new', 'clarifying', 'estimating', 'estimate_sent', 'visit_booked')
  for update;
  if not found then return false; end if;

  update public.visits set status = 'replaced' where enquiry_id = p_enquiry and status <> 'replaced';
  insert into public.visits (enquiry_id, kind, slots) values (p_enquiry, p_kind, p_slots);
  if current_status = 'visit_booked' then
    update public.enquiries set status = case
      when exists (select from public.estimates where enquiry_id = p_enquiry and status = 'sent')
      then 'estimate_sent' else 'estimating' end
    where id = p_enquiry;
  end if;
  insert into public.events (contractor_id, enquiry_id, actor, type, details)
  values (p_contractor, p_enquiry, 'owner', 'visit_offered', jsonb_build_object('kind', p_kind, 'slots', p_slots));
  return true;
end $$;

-- False if the offer changed or the time has passed.
create function public.book_visit(p_enquiry uuid, p_contractor uuid, p_visit uuid, p_slot timestamptz)
returns boolean
language plpgsql set search_path = '' as $$
begin
  perform from public.enquiries
  where id = p_enquiry and contractor_id = p_contractor
    and status in ('new', 'clarifying', 'estimating', 'estimate_sent')
  for update;
  if not found then return false; end if;

  update public.visits set status = 'booked', chosen = p_slot, booked_at = now()
  where id = p_visit and enquiry_id = p_enquiry and status = 'offered'
    and p_slot = any (slots) and p_slot > now();
  if not found then return false; end if;

  update public.enquiries set status = 'visit_booked' where id = p_enquiry;
  insert into public.events (contractor_id, enquiry_id, actor, type, details)
  values (p_contractor, p_enquiry, 'customer', 'visit_booked', jsonb_build_object('at', p_slot));
  return true;
end $$;

revoke all on function public.offer_visit(uuid, uuid, text, timestamptz[]) from public, anon, authenticated;
revoke all on function public.book_visit(uuid, uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.offer_visit(uuid, uuid, text, timestamptz[]) to service_role;
grant execute on function public.book_visit(uuid, uuid, uuid, timestamptz) to service_role;

commit;
