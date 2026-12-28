-- Step 10: the owner's notes, editable quote drafts and the property manager's markup.
begin;

-- What the owner writes or says after a visit or a call. Never shown to the customer.
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.enquiries (id) on delete cascade,
  kind text not null check (kind in ('visit', 'call', 'done')),
  body text not null default '',
  media_paths text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.notes (enquiry_id, created_at);
alter table public.notes enable row level security;
revoke all on public.notes from anon, authenticated;
grant all on public.notes to service_role;

alter table public.quotes
  add column content jsonb,    -- what the owner edits, in the owner's language
  add column ai_content jsonb, -- the AI's first version, to compare with what was sent
  add column sent_at timestamptz,
  add column client_key uuid not null unique default gen_random_uuid(), -- the link for a manager's client
  add column markup_percent numeric(5,2) check (markup_percent between 0 and 100);
create unique index quotes_one_draft on public.quotes (enquiry_id) where status = 'draft';
create unique index quotes_one_sent on public.quotes (enquiry_id) where status = 'sent';

-- Saves the text the customer sees and every line together. False if it no longer waits.
create function public.send_quote(p_quote uuid, p_contractor uuid, p_content jsonb, p_texts jsonb, p_lines jsonb)
returns boolean
language plpgsql set search_path = '' as $$
declare
  enquiry uuid;
begin
  select e.id into enquiry
  from public.quotes q join public.enquiries e on e.id = q.enquiry_id
  where q.id = p_quote and q.status = 'draft' and e.contractor_id = p_contractor
    and e.status not in ('accepted', 'declined', 'closed')
  for update;
  if not found then return false; end if;

  update public.quotes set status = 'superseded' where enquiry_id = enquiry and status = 'sent';
  delete from public.quote_lines where quote_id = p_quote;
  insert into public.quote_lines
    (quote_id, position, line_type, description, quantity, unit, unit_price, percent, amount, price_date)
  select p_quote, l.position, l.line_type, l.description, l.quantity, l.unit, l.unit_price, l.percent, l.amount, l.price_date
  from jsonb_to_recordset(p_lines) as l(position integer, line_type text, description text, quantity numeric,
    unit text, unit_price numeric, percent numeric, amount numeric, price_date date);

  update public.quotes set
    status = 'sent', sent_at = now(), content = p_content,
    inclusions = array(select jsonb_array_elements_text(p_texts -> 'inclusions')),
    exclusions = array(select jsonb_array_elements_text(p_texts -> 'exclusions')),
    risks = array(select jsonb_array_elements_text(p_texts -> 'risks')),
    deposit_terms = p_texts ->> 'depositTerms',
    deposit_percent = (p_content ->> 'depositPercent')::numeric,
    valid_until = (p_content ->> 'validUntil')::date
  where id = p_quote;
  update public.enquiries set status = 'quote_sent' where id = enquiry;
  insert into public.events (contractor_id, enquiry_id, actor, type, details)
  values (p_contractor, enquiry, 'owner', 'quote_sent',
    jsonb_build_object('quote_id', p_quote, 'total', (select sum(amount) from public.quote_lines where quote_id = p_quote)));
  return true;
end $$;
revoke all on function public.send_quote(uuid, uuid, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.send_quote(uuid, uuid, jsonb, jsonb, jsonb) to service_role;

commit;
