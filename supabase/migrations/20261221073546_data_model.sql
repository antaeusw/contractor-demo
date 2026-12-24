-- Step 2: data model. Run once, after 001 and 002.
-- Everything is inside one transaction: if any line fails, nothing changes.
-- Money is in EUR. Percentages are whole numbers, so 25 means 25%.
begin;

-- Contractors: add pricing. These columns are private (see the end of the file).
alter table public.contractors
  add column hourly_rate numeric(10,2) check (hourly_rate >= 0),
  add column ohp_percent numeric(5,2) check (ohp_percent between 0 and 100),
  add column materials_handling_percent numeric(5,2)
    check (materials_handling_percent between 0 and 100),
  add column default_iva_percent numeric(5,2) not null default 21
    check (default_iva_percent in (21, 10)),
  add column deposit_percent numeric(5,2) check (deposit_percent between 0 and 100);

-- Services the contractor offers, with the usual hours for each.
create table public.service_templates (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors (id),
  name jsonb not null check (coalesce(name ->> 'es', '') <> ''), -- {"es": "...", "en": "..."}
  trade text not null,
  in_scope boolean not null default true, -- false: the AI may propose declining, the owner decides
  setup_cleanup_hours numeric(8,4) not null default 0 check (setup_cleanup_hours >= 0),
  labour_hours_per_unit numeric(8,4) not null check (labour_hours_per_unit >= 0),
  unit text not null,
  protection_level text not null default 'standard'
    check (protection_level in ('none', 'standard', 'full')),
  needs_drawing boolean not null default false,
  clarifying_questions text[] not null default '{}', -- in Spanish; the AI asks in the customer's language
  auto_send_estimates boolean not null default false, -- opt-in: skip the owner's review
  created_at timestamptz not null default now()
);

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors (id),
  name text not null,
  trade text,
  contact text,
  account_number text,
  discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  created_at timestamptz not null default now(),
  unique (id, contractor_id)
);

create table public.price_book_items (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors (id),
  supplier_id uuid,
  name text not null,
  unit text not null,
  unit_price numeric(12,2) not null check (unit_price >= 0), -- after supplier discount, before IVA
  price_date date not null default current_date,
  created_at timestamptz not null default now(),
  -- The supplier must belong to the same contractor.
  foreign key (supplier_id, contractor_id) references public.suppliers (id, contractor_id)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors (id),
  name text not null,
  phone text,
  email text,
  language text not null check (language ~ '^[a-z]{2}$'),
  type text not null check (type in ('homeowner', 'property_manager')),
  second_approver_name text,
  second_approver_phone text,
  second_approver_email text,
  consent_at timestamptz, -- when they ticked the consent box
  created_at timestamptz not null default now(),
  unique (id, contractor_id)
);

create table public.enquiries (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors (id),
  customer_id uuid not null,
  status text not null default 'new' check (status in (
    'new', 'clarifying', 'estimating', 'estimate_sent', 'visit_booked',
    'quote_sent', 'accepted', 'decline_proposed', 'declined', 'closed'
  )),
  location text,
  access_notes text,
  parking_notes text,
  media_paths text[] not null default '{}', -- file locations in private storage
  created_at timestamptz not null default now(),
  -- The customer must belong to the same contractor.
  foreign key (customer_id, contractor_id) references public.customers (id, contractor_id),
  unique (id, contractor_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  sender text not null check (sender in ('customer', 'owner', 'ai')),
  original_text text not null,
  original_language text not null check (original_language ~ '^[a-z]{2}$'),
  spanish_translation text,  -- for the owner to read
  customer_translation text, -- when the owner writes in Spanish
  created_at timestamptz not null default now()
);

create table public.estimates (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  low numeric(12,2) not null check (low >= 0),
  high numeric(12,2) not null,
  breakdown jsonb not null default '{}',
  status text not null default 'awaiting_owner'
    check (status in ('awaiting_owner', 'approved', 'rejected', 'sent')),
  owner_approved_at timestamptz,
  auto_sent boolean not null default false,
  created_at timestamptz not null default now(),
  check (high >= low),
  -- Cannot be approved or sent without the owner, unless auto-send was used.
  check (status <> 'approved' or owner_approved_at is not null),
  check (status <> 'sent' or owner_approved_at is not null or auto_sent)
);

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  version integer not null default 1 check (version >= 1),
  status text not null default 'draft' check (status in (
    'draft', 'sent', 'accepted', 'declined', 'expired', 'superseded'
  )),
  inclusions text[] not null default '{}',
  exclusions text[] not null default '{}',
  risks text[] not null default '{}',
  valid_until date,
  deposit_percent numeric(5,2) check (deposit_percent between 0 and 100),
  deposit_terms text,
  accepted_by text,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (enquiry_id, version),
  check (status <> 'accepted' or (accepted_by is not null and accepted_at is not null))
);

create table public.quote_lines (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes (id) on delete cascade,
  position integer not null, -- order shown to the customer
  line_type text not null check (line_type in (
    'materials', 'materials_handling', 'setup_cleanup', 'labour', 'ohp', 'iva'
  )),
  description text not null,
  quantity numeric(12,4), -- materials and hours
  unit text,
  unit_price numeric(12,2),
  percent numeric(5,2),   -- materials handling, OH&P and IVA
  amount numeric(12,2) not null, -- rounded to cents
  unique (quote_id, position),
  check (line_type <> 'iva' or coalesce(percent in (21, 10), false))
);

-- Activity log.
create table public.events (
  id uuid primary key default gen_random_uuid(),
  contractor_id uuid not null references public.contractors (id),
  enquiry_id uuid,
  actor text not null check (actor in ('customer', 'owner', 'ai', 'system')),
  type text not null, -- for example 'estimate_approved'
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  foreign key (enquiry_id, contractor_id)
    references public.enquiries (id, contractor_id) on delete cascade
);

-- Keep the common lookups fast.
create index on public.service_templates (contractor_id);
create index on public.suppliers (contractor_id);
create index on public.price_book_items (contractor_id);
create index on public.price_book_items (supplier_id);
create index on public.customers (contractor_id);
create index on public.enquiries (contractor_id, created_at);
create index on public.enquiries (customer_id);
create index on public.messages (enquiry_id, created_at);
create index on public.estimates (enquiry_id);
create index on public.events (contractor_id, created_at);
create index on public.events (enquiry_id);

-- SECURITY
-- The public may read only the brand columns of contractors, not the prices.
revoke select on public.contractors from anon, authenticated;
grant select (name, slug, logo_url, primary_colour, secondary_colour, languages)
  on public.contractors to anon, authenticated;

-- Every new table: row level security on and no public access at all. There are
-- deliberately no policies yet, which means "nobody". Owner policies come with
-- login; until then only the server's secret key can reach these tables.
do $$
declare
  t text;
begin
  foreach t in array array[
    'service_templates', 'suppliers', 'price_book_items', 'customers', 'enquiries',
    'messages', 'estimates', 'quotes', 'quote_lines', 'events'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant all on public.contractors to service_role;

commit;
