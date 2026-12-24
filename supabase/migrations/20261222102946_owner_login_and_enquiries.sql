-- Step 5: owner login and customer enquiries. Run once, after 006.
-- BEFORE running: create your login in Supabase (Authentication > Users > Add user).
-- If any line fails, nothing changes.
begin;

-- 1. OWNER LOGIN: link the only login to the demo contractor.
alter table public.contractors
  add column owner_id uuid unique references auth.users (id) on delete set null;

do $$
begin
  if (select count(*) from auth.users) <> 1 then
    raise exception 'Expected exactly 1 login, found %. Create yours in Authentication > Users first.',
      (select count(*) from auth.users);
  end if;
  update public.contractors
  set owner_id = (select id from auth.users)
  where slug = 'reformas-demo';
end $$;

-- Settings are now saved by the server after checking the login, so close the
-- two "Demo:" doors that let anyone edit the brand or add logos.
drop policy "Demo: edit demo contractor" on public.contractors;
drop policy "Demo: upload logos" on storage.objects;
revoke update on public.contractors from anon, authenticated;
revoke update (name, logo_url, primary_colour, secondary_colour, languages)
  on public.contractors from anon, authenticated;

-- 2. ENQUIRIES: the map pin and the access questions. Empty means "not answered".
-- access_notes says how to get into a gated community.
alter table public.enquiries
  add column latitude double precision check (latitude between -90 and 90),
  add column longitude double precision check (longitude between -180 and 180),
  add column floor text,
  add column has_lift boolean,
  add column parking_nearby boolean,
  add column unloading_notes text,
  add column gated_community boolean,
  add constraint enquiries_pin_complete check ((latitude is null) = (longitude is null));

-- Private bucket for photos, video and voice notes, 50 MB per file. No storage
-- policies: only one-time links made by the server can add or show files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'enquiry-media', 'enquiry-media', false, 52428800,
  '{image/jpeg,video/mp4,video/quicktime,video/webm,audio/mp4,audio/mpeg,audio/webm,audio/ogg,audio/aac,audio/wav}'
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Saves customer, enquiry, message and log line together, or nothing at all.
create function public.create_enquiry(p jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  contractor uuid := (p ->> 'contractor_id')::uuid;
  enquiry uuid := (p ->> 'id')::uuid;
  customer uuid;
begin
  insert into public.customers (contractor_id, name, phone, email, language, type, consent_at)
  values (contractor, p ->> 'name', p ->> 'phone', p ->> 'email', p ->> 'language', p ->> 'type', now())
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

-- 3. RATE LIMIT: one row per attempt. Holds a scrambled address, never the real
-- one, and forgets it after a day.
create table public.rate_limits (
  key text not null,
  created_at timestamptz not null default now()
);
create index on public.rate_limits (key, created_at);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;
grant all on public.rate_limits to service_role;

-- True if this attempt is allowed, false if there have been too many.
create function public.allow_attempt(p_key text, p_max integer, p_minutes integer) returns boolean
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_key, 0)); -- one at a time per key
  delete from public.rate_limits where created_at < now() - interval '1 day';
  if (select count(*) from public.rate_limits
      where key = p_key and created_at > now() - make_interval(mins => p_minutes)) >= p_max then
    return false;
  end if;
  insert into public.rate_limits (key) values (p_key);
  return true;
end $$;

revoke all on function public.create_enquiry(jsonb) from public, anon, authenticated;
revoke all on function public.allow_attempt(text, integer, integer) from public, anon, authenticated;
grant execute on function public.create_enquiry(jsonb) to service_role;
grant execute on function public.allow_attempt(text, integer, integer) to service_role;

commit;

-- Shows the login that was linked: check that it is your email.
select contractors.name as contractor, users.email as owner
from public.contractors join auth.users on users.id = contractors.owner_id;
