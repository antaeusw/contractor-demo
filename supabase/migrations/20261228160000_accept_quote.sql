-- Step 11: the customer accepts a quote with their name. False if it is no longer open.
begin;
create function public.accept_quote(p_quote uuid, p_contractor uuid, p_name text, p_by_client boolean)
returns boolean
language plpgsql set search_path = '' as $$
declare
  enquiry uuid;
begin
  select e.id into enquiry
  from public.quotes q join public.enquiries e on e.id = q.enquiry_id
  where q.id = p_quote and q.status = 'sent' and e.contractor_id = p_contractor and e.status = 'quote_sent'
    and (q.valid_until is null or q.valid_until >= (now() at time zone 'Europe/Madrid')::date)
  for update;
  if not found then return false; end if;

  update public.quotes set status = 'accepted', accepted_by = p_name, accepted_at = now() where id = p_quote;
  update public.enquiries set status = 'accepted' where id = enquiry;
  insert into public.events (contractor_id, enquiry_id, actor, type, details)
  values (p_contractor, enquiry, 'customer', 'quote_accepted',
    jsonb_build_object('quote_id', p_quote, 'name', p_name, 'by_client', p_by_client));
  return true;
end $$;
revoke all on function public.accept_quote(uuid, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.accept_quote(uuid, uuid, text, boolean) to service_role;
commit;
