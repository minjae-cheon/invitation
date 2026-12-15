-- Run in the SQL Editor of the dedicated invitation project, also for upgrades.
-- Re-running keeps submissions, the couple's plan and checklist, collection dates, files and bucket settings.
-- This also closes the retired guestbook without deleting its messages.
begin;

create table if not exists public.invitation_windows (
  kind text primary key check (kind in ('rsvp', 'snap')),
  opens_at timestamptz not null default now(),
  closes_at timestamptz not null,
  enabled boolean not null default true
);

-- KST, inclusive opening and exclusive closing. Ceremony: 2027-06-12 11:00.
insert into public.invitation_windows (kind, opens_at, closes_at) values
  ('rsvp', now(),                 '2027-06-13 00:00+09'),
  ('snap', '2027-06-05 00:00+09', '2027-06-27 00:00+09')
on conflict (kind) do nothing;

-- The first release exposed a separate guestbook. Retire both public entry points
-- in the same transaction as the upgrade to private greetings on RSVPs.
update public.invitation_windows set enabled = false where kind = 'guestbook' and enabled;
do $$
begin
  if to_regclass('public.guestbook') is not null then
    revoke insert (name, message) on public.guestbook from public, anon, authenticated;
  end if;
  if to_regprocedure('public.latest_guest_messages()') is not null then
    revoke execute on function public.latest_guest_messages() from public, anon, authenticated;
  end if;
end;
$$;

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

-- Older submissions have no edit key. Keep them in the totals and admin list.
alter table public.rsvps add column if not exists message text
  check (char_length(message) <= 300 and message ~ '[^[:space:]]'),
  add column if not exists edit_hash bytea,
  add column if not exists version integer not null default 1 check (version > 0),
  add column if not exists updated_at timestamptz,
  add column if not exists review text not null default 'pending'
    check (review in ('pending', 'distinct', 'excluded'));
update public.rsvps set updated_at = created_at where updated_at is null;
alter table public.rsvps alter column updated_at set default now(),
  alter column updated_at set not null;
create unique index if not exists rsvps_edit_hash_unique on public.rsvps(edit_hash);

-- Add the couple's Auth user IDs here via the Dashboard, never via the public app.
create table if not exists public.rsvp_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- The couple's sheet is independent of guest responses. Keep the revision on clear
-- so a second admin with an old copy cannot inadvertently restore an old list.
create table if not exists public.wedding_plan (
  singleton boolean primary key default true check (singleton),
  revision integer not null default 0 check (revision >= 0),
  updated_at timestamptz,
  plan jsonb
);
insert into public.wedding_plan (singleton) values (true) on conflict do nothing;

-- The shared checklist has its own revision. Replacing the sheet never resets progress.
create table if not exists public.wedding_prep (
  singleton boolean primary key default true check (singleton),
  revision integer not null default 0 check (revision >= 0),
  updated_at timestamptz,
  prep jsonb
);
insert into public.wedding_prep (singleton) values (true) on conflict do nothing;

alter table public.invitation_windows enable row level security;
alter table public.rsvps enable row level security;
alter table public.rsvp_admins enable row level security;
alter table public.wedding_plan enable row level security;
alter table public.wedding_prep enable row level security;
revoke all on public.invitation_windows, public.rsvps, public.rsvp_admins, public.wedding_plan, public.wedding_prep
  from public, anon, authenticated;
revoke insert (name, side, attending, guests, meal, message) on public.rsvps
  from public, anon, authenticated;
grant select on public.invitation_windows to anon;

drop policy if exists invitation_dates on public.invitation_windows;
create policy invitation_dates on public.invitation_windows for select to anon using (true);

drop policy if exists invitation_rsvp on public.rsvps;

-- The browser generates a fresh random key for each new reply before sending.
-- Reuse that key on retries and edits. Only the digest is retained in Postgres.
create or replace function public.save_rsvp(
  p_key text, p_name text, p_side text, p_attending boolean,
  p_guests integer, p_meal boolean, p_message text, p_version integer
) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  digest bytea;
  prior public.rsvps%rowtype;
begin
  if not exists (select 1 from public.invitation_windows where kind = 'rsvp'
                 and enabled and now() >= opens_at and now() < closes_at) then
    raise exception 'rsvp_closed';
  end if;
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' or p_version is null or p_version < 0 then
    raise exception 'rsvp_conflict';
  end if;
  digest := sha256(convert_to(p_key, 'UTF8'));
  -- Account for nonbreaking spaces pasted from mobile contact lists.
  p_name := regexp_replace(p_name, U&'^[[:space:]\00A0\2007\202F\FEFF]+|[[:space:]\00A0\2007\202F\FEFF]+$', '', 'g');
  p_message := nullif(btrim(p_message), '');
  if p_version = 0 then
    insert into public.rsvps (edit_hash, name, side, attending, guests, meal, message)
    values (digest, p_name, p_side, p_attending, p_guests, p_meal, p_message)
    on conflict (edit_hash) do nothing;
    if found then return 1; end if;
  end if;

  -- Serialize concurrent updates and accept an identical retry after a lost reply.
  select * into prior from public.rsvps where edit_hash = digest for update;
  if not found then raise exception 'rsvp_conflict'; end if;
  if prior.review = 'excluded' then raise exception 'rsvp_excluded'; end if;
  if p_version in (prior.version, prior.version - 1)
     and (p_name, p_side, p_attending, p_guests, p_meal, p_message) is not distinct from
         (prior.name, prior.side, prior.attending, prior.guests, prior.meal, prior.message) then
    return prior.version;
  end if;
  if p_version <> prior.version then raise exception 'rsvp_conflict'; end if;
  update public.rsvps
  set name = p_name, side = p_side, attending = p_attending, guests = p_guests,
      meal = p_meal, message = p_message, version = prior.version + 1,
      updated_at = greatest(clock_timestamp(), prior.updated_at + interval '1 microsecond'),
      review = case when name <> p_name or side <> p_side then 'pending' else review end
  where id = prior.id;
  return prior.version + 1;
end;
$$;

create or replace function public.read_rsvp(p_key text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  reply public.rsvps%rowtype;
begin
  if not exists (select 1 from public.invitation_windows where kind = 'rsvp'
                 and enabled and now() >= opens_at and now() < closes_at) then
    raise exception 'rsvp_closed';
  end if;
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into reply from public.rsvps where edit_hash = sha256(convert_to(p_key, 'UTF8'));
  if not found then return null; end if;
  if reply.review = 'excluded' then raise exception 'rsvp_excluded'; end if;
  return jsonb_build_object('name', reply.name, 'side', reply.side,
    'attending', reply.attending, 'guests', reply.guests, 'meal', reply.meal,
    'message', reply.message, 'version', reply.version);
end;
$$;

revoke all on function public.save_rsvp(text,text,text,boolean,integer,boolean,text,integer),
  public.read_rsvp(text) from public, anon, authenticated;
grant execute on function public.save_rsvp(text,text,text,boolean,integer,boolean,text,integer),
  public.read_rsvp(text) to anon;

-- Only flag possible duplicates. Distinct people and unreviewed matches still count.
create or replace view public.rsvp_review with (security_invoker = true) as
  select id, name, side, attending, guests, meal, message, created_at, updated_at, review,
         review = 'pending' and count(*) filter (where review <> 'excluded')
           over (partition by side, lower(regexp_replace(normalize(name, NFC),
                 U&'[[:space:]\00A0\2007\202F\FEFF]+', '', 'g'))) > 1
         as suspected
  from public.rsvps;
revoke all on public.rsvp_review from public, anon, authenticated;

-- Dashboard only. One meal selection covers the entire attending party.
create or replace view public.rsvp_summary with (security_invoker = true) as
  select coalesce(side, 'total') as side,
         count(*) as responses,
         count(*) filter (where not attending) as declines,
         coalesce(sum(guests), 0) as headcount,
         coalesce(sum(guests) filter (where meal), 0) as meals,
         count(*) filter (where suspected) as suspected
  from public.rsvp_review where review <> 'excluded' group by rollup (side);
revoke all on public.rsvp_summary from public, anon, authenticated;

create or replace function public.list_rsvps() returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.rsvp_admins where user_id = auth.uid()) then
    raise exception 'rsvp_forbidden' using errcode = '42501';
  end if;
  return (select coalesce(jsonb_agg(r order by r.created_at desc, r.id), '[]'::jsonb)
          from public.rsvp_review r);
end;
$$;

-- Exclusion is reversible. A newer edit or review requires reloading the row.
create or replace function public.review_rsvp(
  p_id uuid, p_review text, p_updated_at timestamptz
) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.rsvp_admins where user_id = auth.uid()) then
    raise exception 'rsvp_forbidden' using errcode = '42501';
  end if;
  update public.rsvps
  set review = p_review, updated_at = greatest(clock_timestamp(), updated_at + interval '1 microsecond')
  where id = p_id and updated_at = p_updated_at;
  if not found then raise exception 'rsvp_conflict'; end if;
end;
$$;

create or replace function public.get_wedding_plan() returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.rsvp_admins where user_id = auth.uid()) then
    raise exception 'rsvp_forbidden' using errcode = '42501';
  end if;
  return (select jsonb_build_object('revision', revision, 'updated_at', updated_at, 'plan', plan)
          from public.wedding_plan);
end;
$$;

create or replace function public.save_wedding_plan(p_revision integer, p_plan jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.rsvp_admins where user_id = auth.uid()) then
    raise exception 'rsvp_forbidden' using errcode = '42501';
  end if;
  if p_plan is not null then
    if jsonb_typeof(p_plan) is distinct from 'object'
       or p_plan -> 'version' is distinct from '1'::jsonb
       or jsonb_typeof(p_plan -> 'rows') is distinct from 'array'
       or jsonb_typeof(p_plan -> 'contract') is distinct from 'object' then
      raise exception 'plan_invalid';
    end if;
    if jsonb_array_length(p_plan -> 'rows') > 6000 or octet_length(p_plan::text) > 5 * 1024 * 1024 then
      raise exception 'plan_invalid';
    end if;
  end if;
  update public.wedding_plan
    set revision = revision + 1, updated_at = clock_timestamp(), plan = p_plan
    where revision = p_revision;
  if not found then raise exception 'plan_conflict'; end if;
  return public.get_wedding_plan();
end;
$$;

create or replace function public.get_wedding_prep() returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.rsvp_admins where user_id = auth.uid()) then
    raise exception 'rsvp_forbidden' using errcode = '42501';
  end if;
  return (select jsonb_build_object('revision', revision, 'updated_at', updated_at, 'prep', prep)
          from public.wedding_prep);
end;
$$;

create or replace function public.save_wedding_prep(p_revision integer, p_prep jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  guarantee numeric;
begin
  if not exists (select 1 from public.rsvp_admins where user_id = auth.uid()) then
    raise exception 'rsvp_forbidden' using errcode = '42501';
  end if;
  if p_prep is not null then
    if octet_length(p_prep::text) > 32 * 1024
       or jsonb_typeof(p_prep) is distinct from 'object'
       or p_prep -> 'version' is distinct from '1'::jsonb
       or jsonb_typeof(p_prep -> 'checked') is distinct from 'array'
       or jsonb_typeof(p_prep -> 'skipped') is distinct from 'array'
       or jsonb_typeof(p_prep -> 'studio') is distinct from 'string'
       or jsonb_typeof(p_prep -> 'notes') is distinct from 'object'
       or coalesce(jsonb_typeof(p_prep -> 'guarantee'), '') not in ('number', 'null') then
      raise exception 'prep_invalid';
    end if;
    guarantee := (p_prep ->> 'guarantee')::numeric;
    if guarantee not between 0 and 2147483647 or guarantee <> trunc(guarantee)
       or exists (select 1 from jsonb_array_elements((p_prep -> 'checked') || (p_prep -> 'skipped'))
                  where jsonb_typeof(value) <> 'string')
       or exists (select 1 from jsonb_each(p_prep -> 'notes') where jsonb_typeof(value) <> 'string') then
      raise exception 'prep_invalid';
    end if;
  end if;
  update public.wedding_prep
    set revision = revision + 1, updated_at = clock_timestamp(), prep = p_prep
    where revision = p_revision;
  if not found then raise exception 'prep_conflict'; end if;
  return public.get_wedding_prep();
end;
$$;

revoke all on function public.list_rsvps(), public.review_rsvp(uuid,text,timestamptz),
  public.get_wedding_plan(), public.save_wedding_plan(integer,jsonb),
  public.get_wedding_prep(), public.save_wedding_prep(integer,jsonb)
  from public, anon, authenticated;
grant execute on function public.list_rsvps(), public.review_rsvp(uuid,text,timestamptz),
  public.get_wedding_plan(), public.save_wedding_plan(integer,jsonb),
  public.get_wedding_prep(), public.save_wedding_prep(integer,jsonb)
  to authenticated;

-- The project's global file size limit also applies.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wedding-snap', 'wedding-snap', false, 209715200,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
        'video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'])
on conflict (id) do nothing;

-- Random folder per submission, random filename per original. Guests cannot read or overwrite.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage'
                 and tablename = 'objects' and policyname = 'invitation_upload') then
    create policy invitation_upload on storage.objects for insert to anon with check (
      bucket_id = 'wedding-snap'
      and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}[.](jpg|png|webp|heic|heif|mp4|mov|webm|m4v)$'
      and exists (select 1 from public.invitation_windows
                  where kind = 'snap' and enabled and now() >= opens_at and now() < closes_at)
    );
  end if;
end;
$$;

-- Storage keeps per-file custom metadata with the original.
create or replace view public.snap_uploads with (security_invoker = true) as
  select created_at, split_part(name, '/', 1) as session_id, name as file_path,
         user_metadata ->> 'name' as guest_name, user_metadata ->> 'message' as message,
         user_metadata ->> 'originalName' as original_name, metadata ->> 'size' as bytes
  from storage.objects where bucket_id = 'wedding-snap';
revoke all on public.snap_uploads from public, anon, authenticated;

-- Only the current user's membership is checked. Keep the admin table private.
create schema if not exists invitation_private;
create or replace function invitation_private.is_snap_admin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.rsvp_admins where user_id = auth.uid());
$$;
revoke all on function invitation_private.is_snap_admin() from public, anon, authenticated;
grant execute on function invitation_private.is_snap_admin() to authenticated;

-- Storage uses the caller's own session for reading an original.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage'
                 and tablename = 'objects' and policyname = 'invitation_gallery_read') then
    create policy invitation_gallery_read on storage.objects for select to authenticated using (
      bucket_id = 'wedding-snap'
      and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}[.](jpg|png|webp|heic|heif|mp4|mov|webm|m4v)$'
      and (select invitation_private.is_snap_admin())
    );
  end if;
end;
$$;

-- Return one page and its counts from the same snapshot, without exposing storage tables.
create or replace function public.list_wedding_snaps(p_kind text, p_search text, p_offset integer)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not invitation_private.is_snap_admin() then
    raise exception 'rsvp_forbidden' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('all', 'photo', 'video') or char_length(p_search) > 60
     or p_offset is null or p_offset < 0 then
    raise exception 'snap_filter_invalid' using errcode = '22023';
  end if;
  return (
    with matches as (
      select file_path, created_at, guest_name, message, original_name,
             case when bytes ~ '^[0-9]{1,15}$' then bytes::bigint end as bytes,
             case when file_path ~ '[.](mp4|mov|webm|m4v)$' then 'video' else 'photo' end as kind
      from public.snap_uploads
      where file_path ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}[.](jpg|png|webp|heic|heif|mp4|mov|webm|m4v)$'
        and strpos(lower(coalesce(guest_name, '')), lower(coalesce(p_search, ''))) > 0
    ), page as (
      select file_path, created_at, guest_name, message, original_name, bytes
      from matches where p_kind = 'all' or kind = p_kind
      order by created_at desc nulls last, file_path limit 24 offset p_offset
    )
    select jsonb_build_object(
      'photos', count(*) filter (where kind = 'photo'),
      'videos', count(*) filter (where kind = 'video'),
      'total', count(*) filter (where p_kind = 'all' or kind = p_kind),
      'items', (select coalesce(jsonb_agg(page order by created_at desc nulls last, file_path), '[]'::jsonb)
                from page)
    ) from matches
  );
end;
$$;
revoke all on function public.list_wedding_snaps(text,text,integer) from public, anon, authenticated;
grant execute on function public.list_wedding_snaps(text,text,integer) to authenticated;


-- The project's global file size limit also applies. Use file extensions below because
-- browsers may report different MIME types for the same HWP or Office attachment.
insert into storage.buckets (id, name, public, file_size_limit)
values ('wedding-documents', 'wedding-documents', false, 20971520)
on conflict (id) do nothing;

-- Do not reuse a public or unbounded bucket, or silently change a pre-existing one.
do $$
begin
  if not exists (select 1 from storage.buckets where id = 'wedding-documents'
                 and public is false and file_size_limit between 1 and 20971520) then
    raise exception 'documents_unavailable';
  end if;
end;
$$;

create schema if not exists invitation_private;
create or replace function invitation_private.can_access_documents() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.rsvp_admins where user_id = auth.uid())
     and exists (select 1 from storage.buckets where id = 'wedding-documents'
                 and public is false and file_size_limit between 1 and 20971520);
$$;

-- Only a scope and a random UUID go in the path. The original file name is private metadata.
create or replace function invitation_private.document_path(p_name text) returns boolean
language sql immutable strict set search_path = ''
as $$
  select p_name ~ '^(venue|studio|dress|makeup|route|trip|meeting|home|guests|cards|suit|hanbok|formal|ceremony|tasting|family|flowers|hair|snap|plan|reply|cost|gallery|todo)/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}[.](pdf|jpg|jpeg|png|webp|heic|heif|doc|docx|xls|xlsx|ppt|pptx|hwp|hwpx|txt|csv)$';
$$;
revoke all on function invitation_private.can_access_documents(), invitation_private.document_path(text)
  from public, anon, authenticated;
grant execute on function invitation_private.can_access_documents(), invitation_private.document_path(text)
  to authenticated;

-- Restrictive policies keep this bucket private even if another menu has broad
-- permissive policies. They do not grant access to this bucket or to guest snaps.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage'
                 and tablename = 'objects' and policyname = 'invitation_documents_no_guests') then
    create policy invitation_documents_no_guests on storage.objects as restrictive for all to anon
      using (bucket_id <> 'wedding-documents');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage'
                 and tablename = 'objects' and policyname = 'invitation_documents_admins') then
    create policy invitation_documents_admins on storage.objects as restrictive for all to authenticated
      using (bucket_id <> 'wedding-documents' or (select invitation_private.can_access_documents()));
  end if;

  -- Only reading, adding and removing documents are supported. Never overwrite a file.
  if not exists (select 1 from pg_policies where schemaname = 'storage'
                 and tablename = 'objects' and policyname = 'invitation_documents_read') then
    create policy invitation_documents_read on storage.objects for select to authenticated
      using (bucket_id = 'wedding-documents' and invitation_private.document_path(name));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage'
                 and tablename = 'objects' and policyname = 'invitation_documents_insert') then
    create policy invitation_documents_insert on storage.objects for insert to authenticated
      with check (bucket_id = 'wedding-documents' and invitation_private.document_path(name));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage'
                 and tablename = 'objects' and policyname = 'invitation_documents_delete') then
    create policy invitation_documents_delete on storage.objects for delete to authenticated
      using (bucket_id = 'wedding-documents' and invitation_private.document_path(name));
  end if;
end;
$$;

create or replace function public.list_wedding_documents() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not invitation_private.can_access_documents() then
    if exists (select 1 from public.rsvp_admins where user_id = auth.uid()) then
      raise exception 'documents_unavailable';
    end if;
    raise exception 'rsvp_forbidden' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'file_path', name, 'original_name', user_metadata ->> 'originalName',
      'bytes', case when metadata ->> 'size' ~ '^[0-9]{1,15}$' then (metadata ->> 'size')::bigint end,
      'created_at', created_at
    ) order by created_at desc nulls last, name), '[]'::jsonb)
    from storage.objects
    where bucket_id = 'wedding-documents' and invitation_private.document_path(name)
  );
end;
$$;
revoke all on function public.list_wedding_documents() from public, anon, authenticated;
grant execute on function public.list_wedding_documents() to authenticated;

notify pgrst, 'reload schema';
commit;

-- SQL Editor result only. No guest details or account identifiers are returned.
select 'OK' as db,
  (select case when public then 'PUBLIC' else 'PRIVATE' end
     from storage.buckets where id = 'wedding-snap') as wedding_snap,
  (select case when public is false then 'PRIVATE' else 'PUBLIC' end
     from storage.buckets where id = 'wedding-documents') as wedding_documents,
  (select count(*) from public.rsvp_admins) as admins,
  (select enabled and now() >= opens_at and now() < closes_at
     from public.invitation_windows where kind = 'rsvp') as rsvp_open,
  (select opens_at at time zone 'Asia/Seoul'
     from public.invitation_windows where kind = 'snap') as snap_start_kst;
