-- Legacy column migration only. Run setup.sql for the current RSVP functions.
begin;
alter table public.rsvps add column if not exists message text
  check (char_length(message) <= 300 and message ~ '[^[:space:]]');
notify pgrst, 'reload schema';
commit;
