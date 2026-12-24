-- Step 4: suppliers menu, price lists and price dates. Run once, after 005.
-- If any line fails, nothing changes.
begin;

-- Suppliers: "contact" is now the contact person, so move any email out of it.
alter table public.suppliers
  add column phone text,
  add column email text,
  add column website text check (website ~* '^https?://'),
  add column notes text;
update public.suppliers set email = contact, contact = null where contact like '%@%';

-- Price book: remember the supplier's list price and the discount behind the
-- net price, and allow "price_list" as a source. unit_price is still the net price.
alter table public.price_book_items
  add column list_price numeric(12,4) check (list_price >= 0),
  add column discount_percent numeric(5,2) check (discount_percent between 0 and 100),
  drop constraint price_book_items_source_check,
  add constraint price_book_items_source_check
    check (source in ('manual', 'imported_quote', 'price_list'));

-- Quote lines keep the date of the price used, even if the price book changes later.
alter table public.quote_lines
  add column price_date date,
  add constraint quote_lines_price_date_check
    check (price_date is null or line_type = 'materials');

-- Private bucket for price lists, 10 MB per file. No storage policies, so only
-- the server's secret key can read or add files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'price-lists', 'price-lists', false, 10485760,
  '{application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet}'
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

commit;
