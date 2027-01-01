begin;

create table if not exists public.planning_event_deletion_cleanup (
  event_id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  picture_paths text[] not null default '{}'::text[],
  created_at timestamptz not null default now()
);

alter table public.planning_event_deletion_cleanup enable row level security;
revoke all on public.planning_event_deletion_cleanup from anon, authenticated;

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
      )
  );
$$;

create or replace function public.can_delete_planning_image_path(p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_delete_planning_image(
    split_part(p_path, '/', 1),
    split_part(p_path, '/', 2),
    split_part(p_path, '/', 3)
  ) or exists (
    select 1
    from public.planning_event_deletion_cleanup cleanup
    where cleanup.user_id = (select auth.uid())
      and p_path = any(cleanup.picture_paths)
  );
$$;

drop policy if exists "Picture owners can delete event pictures" on storage.objects;
create policy "Picture owners can delete event pictures"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'planning-event-images'
    and public.can_delete_planning_image_path(name)
  );

create or replace function public.prepare_planning_event_deletion(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_picture_paths text[];
begin
  perform 1
  from public.planning_events
  where id = p_event_id
    and created_by = (select auth.uid())
    and published_at is not null;

  if not found then
    raise exception 'Event not found or you are not allowed to delete it.';
  end if;

  select coalesce(array_agg(picture.path), array[]::text[])
  into event_picture_paths
  from (
    select unnest(event.picture_paths) as path
    from public.planning_events event
    where event.id = p_event_id
    union
    select unnest(review.picture_paths) as path
    from public.planning_event_reviews review
    where review.event_id = p_event_id
  ) picture;

  insert into public.planning_event_deletion_cleanup (event_id, user_id, picture_paths)
  values (p_event_id, (select auth.uid()), event_picture_paths)
  on conflict (event_id) do update
    set user_id = excluded.user_id,
        picture_paths = excluded.picture_paths,
        created_at = now();
end;
$$;

create or replace function public.delete_planning_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.prepare_planning_event_deletion(p_event_id);

  delete from public.planning_events
  where id = p_event_id
    and created_by = (select auth.uid())
    and published_at is not null;

  if not found then
    raise exception 'Event not found or you are not allowed to delete it.';
  end if;
end;
$$;

create or replace function public.complete_planning_event_deletion(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.planning_event_deletion_cleanup
  where event_id = p_event_id
    and user_id = (select auth.uid());

  if not found then
    raise exception 'No event picture cleanup is pending for this user.';
  end if;
end;
$$;

revoke all on function public.can_delete_planning_image(text, text, text) from public, anon;
grant execute on function public.can_delete_planning_image(text, text, text) to authenticated;
revoke all on function public.can_delete_planning_image_path(text) from public, anon;
grant execute on function public.can_delete_planning_image_path(text) to authenticated;
revoke all on function public.prepare_planning_event_deletion(uuid) from public, anon;
grant execute on function public.prepare_planning_event_deletion(uuid) to authenticated;
revoke all on function public.delete_planning_event(uuid) from public, anon;
grant execute on function public.delete_planning_event(uuid) to authenticated;
revoke all on function public.complete_planning_event_deletion(uuid) from public, anon;
grant execute on function public.complete_planning_event_deletion(uuid) to authenticated;

commit;
