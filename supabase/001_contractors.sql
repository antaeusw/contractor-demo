-- Contractors: one row per contractor, holding the brand customers see.
create table public.contractors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  logo_url text,
  primary_colour text not null,
  secondary_colour text not null,
  languages text[] not null default '{es,en,de,sv,fi,fr}',
  created_at timestamptz not null default now()
);

-- Public read access only: anyone can read, nobody can add, change or delete
-- through the app's public key.
alter table public.contractors enable row level security;

revoke all on public.contractors from anon, authenticated;
grant select on public.contractors to anon, authenticated;

create policy "Public can read contractors"
  on public.contractors
  for select
  to anon, authenticated
  using (true);

-- Demo contractor (no logo yet).
insert into public.contractors (name, slug, primary_colour, secondary_colour)
values ('Reformas Demo', 'reformas-demo', '#1D4ED8', '#F59E0B');
