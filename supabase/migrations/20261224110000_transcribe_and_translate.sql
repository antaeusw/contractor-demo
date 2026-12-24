-- Step 6: voice notes and videos become messages, and every customer message is
-- translated into Spanish. Runs inside one transaction: all or nothing.
begin;

-- Where the words came from. One message per file, so trying again adds no copies.
alter table public.messages
  add column source text not null default 'text' check (source in ('text', 'voice', 'video')),
  add column media_path text unique,
  add constraint messages_media_has_source check ((media_path is null) = (source = 'text'));

-- pending: not read yet. working: being read now. failed: the owner can try again.
alter table public.enquiries
  add column processing text not null default 'pending'
    check (processing in ('pending', 'working', 'done', 'failed')),
  add column processing_started_at timestamptz;

commit;
