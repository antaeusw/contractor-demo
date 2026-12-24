-- Step 6: the owner picks their own language, and customer messages are
-- translated into it. Runs inside one transaction: all or nothing.
begin;

alter table public.contractors
  add column owner_language text not null default 'es'
    check (owner_language in ('es', 'en', 'de', 'sv', 'fi', 'fr'));

-- Replaces spanish_translation, which the app no longer uses.
alter table public.messages
  add column owner_translation text,
  add column owner_translation_language text check (owner_translation_language ~ '^[a-z]{2}$'),
  add constraint messages_owner_translation_complete
    check ((owner_translation is null) = (owner_translation_language is null));

update public.messages
set owner_translation = spanish_translation, owner_translation_language = 'es'
where spanish_translation is not null;

commit;
