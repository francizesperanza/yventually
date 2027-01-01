begin;

alter table public.notifications
  drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check
  check (kind in (
    'group_invite',
    'group_invite_sent',
    'group_invite_response',
    'pal_message',
    'event_invite',
    'event_response',
    'event_edited',
    'event_review',
    'event_deleted'
  ));

create or replace function public.delete_planning_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_title text;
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

  insert into public.notifications (recipient_id, kind, message)
  select attendee.user_id,
         'event_deleted',
         'The event "' || event_title || '" was cancelled by its creator.'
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
