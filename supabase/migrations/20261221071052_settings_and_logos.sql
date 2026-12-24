-- Step 1e: logo storage, and editing the demo contractor without a login.
-- DEMO ONLY: until there is a login, anyone who opens /settings can edit the
-- demo contractor. Replace the two "Demo:" policies when login is added.
-- Safe to run more than once.

-- 1. Public bucket for logos: PNG only, 1 MB at most (the app converts for you).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 1048576, '{image/png}')
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- 2. Allow adding logos to the demo contractor's folder (no replacing or deleting).
drop policy if exists "Demo: upload logos" on storage.objects;
create policy "Demo: upload logos"
  on storage.objects
  for insert
  to anon, authenticated
  with check (
    bucket_id = 'logos'
    and (storage.foldername(name))[1] = 'reformas-demo'
  );

-- 3. Allow editing only these columns, and only on the demo contractor.
grant update (name, logo_url, primary_colour, secondary_colour, languages)
  on public.contractors to anon, authenticated;

drop policy if exists "Demo: edit demo contractor" on public.contractors;
create policy "Demo: edit demo contractor"
  on public.contractors
  for update
  to anon, authenticated
  using (slug = 'reformas-demo')
  with check (slug = 'reformas-demo');

-- 4. Refuse values that would break the customer pages.
alter table public.contractors
  drop constraint if exists contractors_name_valid,
  drop constraint if exists contractors_colours_valid,
  drop constraint if exists contractors_languages_valid,
  drop constraint if exists contractors_logo_url_valid;

alter table public.contractors
  add constraint contractors_name_valid
    check (char_length(btrim(name)) between 1 and 60),
  add constraint contractors_colours_valid
    check (primary_colour ~* '^#[0-9a-f]{6}$' and secondary_colour ~* '^#[0-9a-f]{6}$'),
  add constraint contractors_languages_valid
    check (cardinality(languages) >= 1 and languages <@ '{es,en,de,sv,fi,fr}'::text[]),
  add constraint contractors_logo_url_valid
    check (starts_with(logo_url, 'https://gipylybzlkwvcxmsoour.supabase.co/storage/v1/object/public/logos/'));
