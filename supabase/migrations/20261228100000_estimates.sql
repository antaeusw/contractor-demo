-- Step 8: estimates the owner reviews, and the customer's wish to book.
begin;
alter table public.estimates
  add column ai_breakdown jsonb; -- the AI's first version, to compare with what the owner sent
create unique index estimates_one_waiting on public.estimates (enquiry_id) where status = 'awaiting_owner';

alter table public.enquiries
  add column visit_wish text check (visit_wish in ('visit', 'video')),
  add column visit_wished_at timestamptz;
commit;
