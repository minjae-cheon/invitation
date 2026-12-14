-- For invitation projects that installed the previous setup.sql.
-- Close public access without deleting messages or changing RSVP or snap settings.
begin;

update public.invitation_windows set enabled = false where kind = 'guestbook';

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

commit;
