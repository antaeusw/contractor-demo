-- Step 6b: finds requests to delete. This only lists them; it deletes nothing.
-- Listed: last contact before the given date, and no quote was accepted.
create function public.expired_enquiries(p_before timestamptz)
returns table (id uuid, contractor_id uuid, customer_id uuid, last_contact timestamptz)
language sql stable set search_path = '' as $$
  select e.id, e.contractor_id, e.customer_id, contact.at
  from public.enquiries e
  cross join lateral (
    select greatest(
      e.created_at,
      (select max(m.created_at) from public.messages m where m.enquiry_id = e.id),
      (select max(v.created_at) from public.events v
        where v.enquiry_id = e.id and v.actor in ('customer', 'owner'))
    ) as at
  ) contact
  where contact.at < p_before
    and not exists (
      select from public.quotes q
      where q.enquiry_id = e.id and (q.status = 'accepted' or q.accepted_at is not null)
    )
  order by contact.at;
$$;

revoke all on function public.expired_enquiries(timestamptz) from public, anon, authenticated;
grant execute on function public.expired_enquiries(timestamptz) to service_role;
