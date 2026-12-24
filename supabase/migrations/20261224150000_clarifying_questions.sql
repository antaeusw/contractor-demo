-- Step 7: follow-up questions, sorting, contact mode and customer replies.
begin;

-- owner_only: the AI only prepares drafts. ai_assists: it may ask questions itself.
alter table public.customers
  add column contact_mode text not null default 'ai_assists'
    check (contact_mode in ('owner_only', 'ai_assists'));

alter table public.enquiries
  add column triage text check (triage in ('in_scope', 'needs_visit', 'out_of_scope')),
  add column triage_reason text, -- for the owner, in the owner's language
  add column service_template_id uuid references public.service_templates (id) on delete set null,
  add column assess_needed boolean not null default true; -- new information the AI has not read
update public.enquiries set assess_needed = false; -- only new requests from now on

-- draft: waits for the owner, the customer cannot see it.
alter table public.messages
  add column kind text not null default 'message' check (kind in ('message', 'question', 'decline')),
  add column status text not null default 'sent' check (status in ('draft', 'sent', 'discarded')),
  add column photo_count integer not null default 0 check (photo_count >= 0);

-- As before, plus: someone who already contacted this contractor starts as "owner only".
create or replace function public.create_enquiry(p jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  contractor uuid := (p ->> 'contractor_id')::uuid;
  enquiry uuid := (p ->> 'id')::uuid;
  customer uuid;
  known boolean;
begin
  known := exists (
    select from public.customers c
    where c.contractor_id = contractor
      and (regexp_replace(c.phone, '\D', '', 'g') = regexp_replace(p ->> 'phone', '\D', '', 'g')
        or lower(c.email) = lower(p ->> 'email'))
  );

  insert into public.customers
    (contractor_id, name, phone, email, language, type, consent_at, contact_mode)
  values (contractor, p ->> 'name', p ->> 'phone', p ->> 'email', p ->> 'language', p ->> 'type', now(),
    case when known then 'owner_only' else 'ai_assists' end)
  returning id into customer;

  insert into public.enquiries
    (id, contractor_id, customer_id, location, latitude, longitude, floor, has_lift,
     parking_nearby, unloading_notes, gated_community, access_notes, media_paths)
  values
    (enquiry, contractor, customer, p ->> 'location',
     (p ->> 'latitude')::double precision, (p ->> 'longitude')::double precision,
     p ->> 'floor', (p ->> 'has_lift')::boolean, (p ->> 'parking_nearby')::boolean,
     p ->> 'unloading_notes', (p ->> 'gated_community')::boolean, p ->> 'access_notes',
     array(select jsonb_array_elements_text(p -> 'media_paths')));

  if p ->> 'description' is not null then
    insert into public.messages (enquiry_id, sender, original_text, original_language)
    values (enquiry, 'customer', p ->> 'description', p ->> 'language');
  end if;

  insert into public.events (contractor_id, enquiry_id, actor, type, details)
  values (contractor, enquiry, 'customer', 'enquiry_received',
    jsonb_build_object('language', p ->> 'language', 'files', jsonb_array_length(p -> 'media_paths'),
      'consent_version', p ->> 'consent_version'));
end $$;

-- Saves a customer's reply and its files together, and asks for a new reading.
create function public.add_reply(p_enquiry uuid, p_text text, p_language text, p_media text[], p_photos integer)
returns void
language plpgsql set search_path = '' as $$
declare
  contractor uuid;
begin
  update public.enquiries
  set media_paths = media_paths || p_media, processing = 'pending', assess_needed = true
  where id = p_enquiry and status not in ('declined', 'closed')
  returning contractor_id into strict contractor;

  if p_text is not null or p_photos > 0 then
    insert into public.messages (enquiry_id, sender, original_text, original_language, photo_count)
    values (p_enquiry, 'customer', coalesce(p_text, ''), p_language, p_photos);
  end if;

  insert into public.events (contractor_id, enquiry_id, actor, type, details)
  values (contractor, p_enquiry, 'customer', 'reply_received',
    jsonb_build_object('files', cardinality(p_media)));
end $$;

revoke all on function public.create_enquiry(jsonb) from public, anon, authenticated;
revoke all on function public.add_reply(uuid, text, text, text[], integer) from public, anon, authenticated;
grant execute on function public.create_enquiry(jsonb) to service_role;
grant execute on function public.add_reply(uuid, text, text, text[], integer) to service_role;

commit;
