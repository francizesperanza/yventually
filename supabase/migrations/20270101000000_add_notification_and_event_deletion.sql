begin;

drop policy if exists "Users can delete their notifications" on public.notifications;
create policy "Users can delete their notifications"
  on public.notifications
  for delete
  to authenticated
  using (recipient_id = (select auth.uid()));

grant delete on public.notifications to authenticated;

create or replace function public.can_delete_planning_image(
  p_event_id text,
  p_owner_id text,
  p_category text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.planning_events event
    where event.id::text = p_event_id
      and (
        (
          p_owner_id = (select auth.uid())::text
          and (
            (p_category = 'event' and event.created_by = (select auth.uid()))
            or (
              p_category = 'review'
              and exists (
                select 1
                from public.planning_event_attendees attendee
                where attendee.event_id = event.id
                  and attendee.user_id = (select auth.uid())
              )
            )
          )
        )
        or (
          event.created_by = (select auth.uid())
          and p_category in ('event', 'review')
        )
      )
  );
$$;

create or replace function public.delete_planning_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.planning_events
  where id = p_event_id
    and created_by = (select auth.uid())
    and published_at is not null;

  if not found then
    raise exception 'Event not found or you are not allowed to delete it.';
  end if;
end;
$$;

revoke all on function public.can_delete_planning_image(text, text, text) from public, anon;
grant execute on function public.can_delete_planning_image(text, text, text) to authenticated;
revoke all on function public.delete_planning_event(uuid) from public, anon;
grant execute on function public.delete_planning_event(uuid) to authenticated;

commit;
