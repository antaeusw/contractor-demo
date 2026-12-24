-- Step 3: import past quotes. Run once, after 004.
-- If any line fails, nothing changes.
begin;

-- Private bucket for uploaded quotes, 10 MB per file. There are deliberately no
-- storage policies for it: only the server's secret key can read or add files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'past-quotes', 'past-quotes', false, 10485760,
  '{application/pdf,image/jpeg,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet}'
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Remember where each service and price came from, and when.
alter table public.service_templates
  add column source text not null default 'manual' check (source in ('manual', 'imported_quote')),
  add column imported_at timestamptz,
  add column source_file text;

alter table public.price_book_items
  add column source text not null default 'manual' check (source in ('manual', 'imported_quote')),
  add column imported_at timestamptz,
  add column source_file text;

-- Usual inclusions and exclusions, and where each setting came from, for example
-- {"hourly_rate": {"source": "imported_quote", "imported_at": "...", "source_file": "..."}}
-- These columns are private: the public can only read the brand columns (see 003).
alter table public.contractors
  add column typical_inclusions text[] not null default '{}',
  add column typical_exclusions text[] not null default '{}',
  add column setting_sources jsonb not null default '{}';

commit;
