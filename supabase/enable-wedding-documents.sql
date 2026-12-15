-- Run once after the invitation's administrator setup. Safe to repeat.
-- Adds only private wedding documents. Guest snaps, RSVP and preparation records stay separate.
begin;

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

select 'OK' as documents,
  (select case when public is false then 'PRIVATE' else 'PUBLIC' end
     from storage.buckets where id = 'wedding-documents') as wedding_documents,
  (select count(*) from public.rsvp_admins) as admins;
