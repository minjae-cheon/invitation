-- Run once in the invitation project's SQL Editor after the admin setup.
-- Safe to repeat. Leaves accounts, files, upload permissions and dates untouched.
begin;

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

notify pgrst, 'reload schema';
commit;

select 'OK' as gallery,
  (select case when public then 'PUBLIC' else 'PRIVATE' end
     from storage.buckets where id = 'wedding-snap') as wedding_snap,
  (select count(*) from public.rsvp_admins) as admins;
