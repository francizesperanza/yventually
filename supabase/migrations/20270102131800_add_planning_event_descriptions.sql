begin;

alter table public.planning_events
  add column if not exists description text not null default '';

alter table public.planning_events
  drop constraint if exists planning_events_description_length_check;
alter table public.planning_events
  add constraint planning_events_description_length_check
  check (char_length(description) <= 2000);

create or replace function public.create_planning_event_with_description(
  p_group_id uuid,
  p_title text,
  p_event_date date,
  p_all_day boolean,
  p_start_time time,
  p_end_time time,
  p_time_zone text,
  p_color text,
  p_location text,
  p_description text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  new_event_id uuid;
begin
  if char_length(coalesce(p_description, '')) > 2000 then
    raise exception 'Event descriptions can be up to 2,000 characters.';
  end if;

  new_event_id := public.create_planning_event(
    p_group_id,
    p_title,
    p_event_date,
    p_all_day,
    p_start_time,
    p_end_time,
    p_time_zone,
    p_color,
    p_location
  );

  update public.planning_events
  set description = trim(coalesce(p_description, '')),
      updated_at = now()
  where id = new_event_id
    and created_by = actor_id
    and published_at is null;

  if not found then
    raise exception 'The event draft could not be updated with its description.';
  end if;

  return new_event_id;
end;
$$;

create or replace function public.update_planning_event_with_description(
  p_event_id uuid,
  p_title text,
  p_event_date date,
  p_all_day boolean,
  p_start_time time,
  p_end_time time,
  p_time_zone text,
  p_color text,
  p_location text,
  p_description text,
  p_picture_paths text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if char_length(coalesce(p_description, '')) > 2000 then
    raise exception 'Event descriptions can be up to 2,000 characters.';
  end if;

  perform public.update_planning_event(
    p_event_id,
    p_title,
    p_event_date,
    p_all_day,
    p_start_time,
    p_end_time,
    p_time_zone,
    p_color,
    p_location,
    p_picture_paths
  );

  update public.planning_events
  set description = trim(coalesce(p_description, '')),
      updated_at = now()
  where id = p_event_id
    and created_by = (select auth.uid())
    and published_at is not null;

  if not found then
    raise exception 'The event description could not be updated.';
  end if;
end;
$$;

revoke all on function public.create_planning_event_with_description(
  uuid, text, date, boolean, time, time, text, text, text, text
) from public, anon;
revoke all on function public.update_planning_event_with_description(
  uuid, text, date, boolean, time, time, text, text, text, text, text[]
) from public, anon;

grant execute on function public.create_planning_event_with_description(
  uuid, text, date, boolean, time, time, text, text, text, text
) to authenticated;
grant execute on function public.update_planning_event_with_description(
  uuid, text, date, boolean, time, time, text, text, text, text, text[]
) to authenticated;

commit;
