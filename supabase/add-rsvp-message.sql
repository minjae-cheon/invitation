-- Run once in the invitation project's SQL Editor. Existing replies stay intact.
begin;
alter table public.rsvps add column if not exists message text
  check (char_length(message) <= 300 and message ~ '[^[:space:]]');
grant insert (message) on public.rsvps to anon;
notify pgrst, 'reload schema';
commit;
