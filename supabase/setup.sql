-- Run once in the SQL Editor of a dedicated Supabase project.
-- Re-running keeps submissions, files, and any adjusted collection dates.
begin;

create table if not exists public.invitation_windows (
  kind text primary key check (kind in ('rsvp', 'guestbook', 'snap')),
  opens_at timestamptz not null default now(),
  closes_at timestamptz not null,
  enabled boolean not null default true
);

-- KST, inclusive opening and exclusive closing. Ceremony: 2027-06-12 11:00.
insert into public.invitation_windows (kind, opens_at, closes_at) values
  ('rsvp',      now(),                     '2027-06-13 00:00+09'),
  ('guestbook', now(),                     '2027-07-13 00:00+09'),
  ('snap',      '2027-06-05 00:00+09',     '2027-06-27 00:00+09')
on conflict (kind) do nothing;

create table if not exists public.rsvps (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 30),
  side text not null check (side in ('groom', 'bride')),
  attending boolean not null,
  guests integer not null,
  meal boolean not null,
  check ((attending and guests between 1 and 20)
      or (not attending and guests = 0 and not meal))
);

create table if not exists public.guestbook (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 30),
  message text not null check (char_length(btrim(message)) between 1 and 500)
);

alter table public.invitation_windows enable row level security;
alter table public.rsvps enable row level security;
alter table public.guestbook enable row level security;
revoke all on public.invitation_windows, public.rsvps, public.guestbook
  from public, anon, authenticated;
grant select on public.invitation_windows to anon;
grant insert (name, side, attending, guests, meal) on public.rsvps to anon;
grant insert (name, message) on public.guestbook to anon;

drop policy if exists invitation_dates on public.invitation_windows;
create policy invitation_dates on public.invitation_windows for select to anon using (true);

drop policy if exists invitation_rsvp on public.rsvps;
create policy invitation_rsvp on public.rsvps for insert to anon with check (
  exists (select 1 from public.invitation_windows
          where kind = 'rsvp' and enabled and now() >= opens_at and now() < closes_at)
);

drop policy if exists invitation_guestbook on public.guestbook;
create policy invitation_guestbook on public.guestbook for insert to anon with check (
  exists (select 1 from public.invitation_windows
          where kind = 'guestbook' and enabled and now() >= opens_at and now() < closes_at)
);

-- Only this fixed projection of the latest 50 messages is publicly readable.
create or replace function public.latest_guest_messages()
returns table (id uuid, name text, message text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select g.id, g.name, g.message, g.created_at from public.guestbook g
  order by g.created_at desc, g.id desc limit 50;
$$;
revoke all on function public.latest_guest_messages() from public, anon, authenticated;
grant execute on function public.latest_guest_messages() to anon;

-- Dashboard only. One meal selection covers the entire attending party.
create or replace view public.rsvp_summary with (security_invoker = true) as
  select coalesce(side, 'total') as side,
         count(*) as responses,
         count(*) filter (where not attending) as declines,
         coalesce(sum(guests), 0) as headcount,
         coalesce(sum(guests) filter (where meal), 0) as meals
  from public.rsvps group by rollup (side);
revoke all on public.rsvp_summary from public, anon, authenticated;

-- The project's global file size limit also applies.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wedding-snap', 'wedding-snap', false, 209715200,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
        'video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Random folder per submission, random filename per original. No read or overwrite policy.
drop policy if exists invitation_upload on storage.objects;
create policy invitation_upload on storage.objects for insert to anon with check (
  bucket_id = 'wedding-snap'
  and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}[.](jpg|png|webp|heic|heif|mp4|mov|webm|m4v)$'
  and exists (select 1 from public.invitation_windows
              where kind = 'snap' and enabled and now() >= opens_at and now() < closes_at)
);

-- Storage keeps per-file custom metadata with the original.
create or replace view public.snap_uploads with (security_invoker = true) as
  select created_at, split_part(name, '/', 1) as session_id, name as file_path,
         user_metadata ->> 'name' as guest_name, user_metadata ->> 'message' as message,
         user_metadata ->> 'originalName' as original_name, metadata ->> 'size' as bytes
  from storage.objects where bucket_id = 'wedding-snap';
revoke all on public.snap_uploads from public, anon, authenticated;
commit;
