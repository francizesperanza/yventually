begin;

create or replace function public.delete_planning_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_title text;
  canceller_name text;
begin
  perform public.prepare_planning_event_deletion(p_event_id);

  select title
  into event_title
  from public.planning_events
  where id = p_event_id
    and created_by = (select auth.uid())
    and published_at is not null;

  if not found then
    raise exception 'Event not found or you are not allowed to delete it.';
  end if;

  select coalesce(nullif(profile.username, ''), 'A pal')
  into canceller_name
  from public.profiles profile
  where profile.id = (select auth.uid());
  canceller_name := coalesce(canceller_name, 'A pal');

  insert into public.notifications (recipient_id, kind, message)
  select attendee.user_id,
         'event_deleted',
         canceller_name || ' cancelled the event "' || event_title || '".'
  from public.planning_event_attendees attendee
  where attendee.event_id = p_event_id
    and attendee.user_id <> (select auth.uid());

  delete from public.planning_events
  where id = p_event_id
    and created_by = (select auth.uid())
    and published_at is not null;

  if not found then
    raise exception 'Event not found or you are not allowed to delete it.';
  end if;
end;
$$;

revoke all on function public.delete_planning_event(uuid) from public, anon;
grant execute on function public.delete_planning_event(uuid) to authenticated;

commit;
