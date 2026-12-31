begin;

create table public.planning_events (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 100),
  event_date date not null,
  all_day boolean not null default true,
  start_time time,
  end_time time,
  time_zone text not null,
  color text not null default 'yellow'
    check (color in ('yellow', 'orange', 'red', 'green', 'blue', 'purple')),
  location text not null default '' check (char_length(location) <= 200),
  picture_paths text[] not null default '{}'::text[]
    check (cardinality(picture_paths) <= 3),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (all_day and start_time is null and end_time is null)
    or (
      not all_day
      and start_time is not null
      and end_time is not null
      and end_time > start_time
    )
  )
);

create table public.planning_event_attendees (
  event_id uuid not null references public.planning_events (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  response text not null default 'pending'
    check (response in ('pending', 'thinking', 'accepted', 'declined')),
  responded_at timestamptz,
  primary key (event_id, user_id)
);

create table public.planning_event_reviews (
  event_id uuid not null,
  reviewer_id uuid not null,
  rating smallint not null check (rating between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 2000),
  picture_paths text[] not null default '{}'::text[]
    check (cardinality(picture_paths) <= 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, reviewer_id),
  foreign key (event_id, reviewer_id)
    references public.planning_event_attendees (event_id, user_id)
    on delete cascade
);

alter table public.notifications
  add column event_id uuid references public.planning_events (id) on delete cascade;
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
    'event_review'
  ));

create index planning_events_group_date_idx
  on public.planning_events (group_id, event_date)
  where published_at is not null;
create index planning_event_attendees_user_idx
  on public.planning_event_attendees (user_id, response);
create index notifications_recipient_event_idx
  on public.notifications (recipient_id, event_id);

alter table public.planning_events enable row level security;
alter table public.planning_event_attendees enable row level security;
alter table public.planning_event_reviews enable row level security;

create or replace function public.can_view_planning_event(p_event_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.planning_events event
    where event.id = p_event_id
      and (
        event.created_by = (select auth.uid())
        or exists (
          select 1
          from public.planning_event_attendees attendee
          where attendee.event_id = event.id
            and attendee.user_id = (select auth.uid())
        )
      )
  );
$$;

create or replace function public.is_planning_event_complete(
  p_event_date date,
  p_all_day boolean,
  p_end_time time,
  p_time_zone text
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case
    when p_all_day then
      p_event_date < (now() at time zone p_time_zone)::date
    else
      p_event_date < (now() at time zone p_time_zone)::date
      or (
        p_event_date = (now() at time zone p_time_zone)::date
        and p_end_time < (now() at time zone p_time_zone)::time
      )
  end;
$$;

create or replace function public.can_view_planning_image(p_event_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.planning_events event
    join public.planning_event_attendees attendee on attendee.event_id = event.id
    where event.id::text = p_event_id
      and (
        event.created_by = (select auth.uid())
        or attendee.user_id = (select auth.uid())
      )
  );
$$;

create or replace function public.can_upload_planning_image(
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
  select p_owner_id = (select auth.uid())::text
    and exists (
      select 1
      from public.planning_events event
      where event.id::text = p_event_id
        and (
          (
            p_category = 'event'
            and event.created_by = (select auth.uid())
          )
          or (
            p_category = 'review'
            and exists (
              select 1
              from public.planning_event_attendees attendee
              where attendee.event_id = event.id
                and attendee.user_id = (select auth.uid())
                and attendee.response = 'accepted'
            )
            and public.is_planning_event_complete(
              event.event_date,
              event.all_day,
              event.end_time,
              event.time_zone
            )
          )
        )
    );
$$;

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
  select p_owner_id = (select auth.uid())::text
    and exists (
      select 1
      from public.planning_events event
      where event.id::text = p_event_id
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
    );
$$;

drop policy if exists "Event participants can read planning events" on public.planning_events;
create policy "Event participants can read planning events"
  on public.planning_events
  for select
  to authenticated
  using (public.can_view_planning_event(id));

drop policy if exists "Event participants can read attendee responses" on public.planning_event_attendees;
create policy "Event participants can read attendee responses"
  on public.planning_event_attendees
  for select
  to authenticated
  using (public.can_view_planning_event(event_id));

drop policy if exists "Event participants can read reviews" on public.planning_event_reviews;
create policy "Event participants can read reviews"
  on public.planning_event_reviews
  for select
  to authenticated
  using (public.can_view_planning_event(event_id));

revoke all on public.planning_events, public.planning_event_attendees, public.planning_event_reviews
  from anon, authenticated;
grant select on public.planning_events, public.planning_event_attendees, public.planning_event_reviews
  to authenticated;
grant all on public.planning_events, public.planning_event_attendees, public.planning_event_reviews
  to service_role;

create or replace function public.create_planning_event(
  p_group_id uuid,
  p_title text,
  p_event_date date,
  p_all_day boolean,
  p_start_time time,
  p_end_time time,
  p_time_zone text,
  p_color text,
  p_location text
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
  if actor_id is null then
    raise exception 'Sign in to create an event.';
  end if;
  if not exists (
    select 1
    from public.group_members member
    where member.group_id = p_group_id
      and member.user_id = actor_id
  ) then
    raise exception 'You are not a member of this group.';
  end if;
  if p_title is null or char_length(trim(p_title)) not between 1 and 100 then
    raise exception 'Event titles must be between 1 and 100 characters.';
  end if;
  if p_location is not null and char_length(p_location) > 200 then
    raise exception 'Locations can be up to 200 characters.';
  end if;
  if p_color is null or p_color not in ('yellow', 'orange', 'red', 'green', 'blue', 'purple') then
    raise exception 'Choose a valid event color.';
  end if;
  if p_time_zone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names zone where zone.name = p_time_zone
  ) then
    raise exception 'Choose a valid time zone.';
  end if;
  if p_all_day is null
    or (p_all_day and (p_start_time is not null or p_end_time is not null))
    or (
      not p_all_day
      and (
        p_start_time is null
        or p_end_time is null
        or p_end_time <= p_start_time
      )
    ) then
    raise exception 'Choose an all-day event or a valid start and end time.';
  end if;

  insert into public.planning_events (
    group_id,
    created_by,
    title,
    event_date,
    all_day,
    start_time,
    end_time,
    time_zone,
    color,
    location
  )
  values (
    p_group_id,
    actor_id,
    trim(p_title),
    p_event_date,
    p_all_day,
    p_start_time,
    p_end_time,
    p_time_zone,
    p_color,
    coalesce(trim(p_location), '')
  )
  returning id into new_event_id;

  insert into public.planning_event_attendees (event_id, user_id, response, responded_at)
  values (new_event_id, actor_id, 'accepted', now());

  return new_event_id;
end;
$$;

create or replace function public.set_planning_event_pictures(
  p_event_id uuid,
  p_picture_paths text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
begin
  if not exists (
    select 1
    from public.planning_events event
    where event.id = p_event_id
      and event.created_by = actor_id
      and event.published_at is null
  ) then
    raise exception 'This event is no longer an unpublished draft.';
  end if;
  if cardinality(coalesce(p_picture_paths, '{}'::text[])) > 3
    or exists (
      select 1
      from unnest(coalesce(p_picture_paths, '{}'::text[])) as picture_path(path)
      where picture_path.path is null or picture_path.path !~ (
        '^' || p_event_id::text || '/' || actor_id::text || '/event/[^/]+$'
      )
    ) then
    raise exception 'Choose up to 3 valid event pictures.';
  end if;

  update public.planning_events
  set picture_paths = coalesce(p_picture_paths, '{}'::text[]),
      updated_at = now()
  where id = p_event_id;
end;
$$;

create or replace function public.publish_planning_event(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  event_row public.planning_events%rowtype;
  creator_name text;
  group_name text;
begin
  select * into event_row
  from public.planning_events
  where id = p_event_id
  for update;

  if not found or event_row.created_by <> actor_id or event_row.published_at is not null then
    raise exception 'This event draft cannot be published.';
  end if;
  if not exists (
    select 1 from public.group_members member
    where member.group_id = event_row.group_id and member.user_id = actor_id
  ) then
    raise exception 'You are no longer a member of this group.';
  end if;

  insert into public.planning_event_attendees (event_id, user_id, response)
  select event_row.id, member.user_id, 'pending'
  from public.group_members member
  where member.group_id = event_row.group_id
    and member.user_id <> actor_id
  on conflict (event_id, user_id) do nothing;

  update public.planning_events
  set published_at = now(), updated_at = now()
  where id = event_row.id;

  select coalesce(nullif(profile.username, ''), 'A pal')
  into creator_name
  from public.profiles profile
  where profile.id = actor_id;
  creator_name := coalesce(creator_name, 'A pal');

  select coalesce(group_row.name, 'your pals')
  into group_name
  from public.groups group_row
  where group_row.id = event_row.group_id;

  insert into public.notifications (recipient_id, event_id, kind, message)
  select attendee.user_id,
         event_row.id,
         'event_invite',
         creator_name || ' invited you to "' || event_row.title || '" with ' || group_name || '.'
  from public.planning_event_attendees attendee
  where attendee.event_id = event_row.id
    and attendee.user_id <> actor_id;
end;
$$;

create or replace function public.update_planning_event(
  p_event_id uuid,
  p_title text,
  p_event_date date,
  p_all_day boolean,
  p_start_time time,
  p_end_time time,
  p_time_zone text,
  p_color text,
  p_location text,
  p_picture_paths text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  event_row public.planning_events%rowtype;
  editor_name text;
begin
  select * into event_row
  from public.planning_events
  where id = p_event_id
  for update;

  if not found or event_row.created_by <> actor_id or event_row.published_at is null then
    raise exception 'Only the event creator can edit a published event.';
  end if;
  if p_title is null or char_length(trim(p_title)) not between 1 and 100 then
    raise exception 'Event titles must be between 1 and 100 characters.';
  end if;
  if p_location is not null and char_length(p_location) > 200 then
    raise exception 'Locations can be up to 200 characters.';
  end if;
  if p_color is null or p_color not in ('yellow', 'orange', 'red', 'green', 'blue', 'purple') then
    raise exception 'Choose a valid event color.';
  end if;
  if p_time_zone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names zone where zone.name = p_time_zone
  ) then
    raise exception 'Choose a valid time zone.';
  end if;
  if p_all_day is null
    or (p_all_day and (p_start_time is not null or p_end_time is not null))
    or (
      not p_all_day
      and (
        p_start_time is null
        or p_end_time is null
        or p_end_time <= p_start_time
      )
    ) then
    raise exception 'Choose an all-day event or a valid start and end time.';
  end if;
  if cardinality(coalesce(p_picture_paths, '{}'::text[])) > 3
    or exists (
      select 1
      from unnest(coalesce(p_picture_paths, '{}'::text[])) as picture_path(path)
      where picture_path.path is null or picture_path.path !~ (
        '^' || p_event_id::text || '/' || actor_id::text || '/event/[^/]+$'
      )
    ) then
    raise exception 'Choose up to 3 valid event pictures.';
  end if;

  update public.planning_events
  set title = trim(p_title),
      event_date = p_event_date,
      all_day = p_all_day,
      start_time = p_start_time,
      end_time = p_end_time,
      time_zone = p_time_zone,
      color = p_color,
      location = coalesce(trim(p_location), ''),
      picture_paths = coalesce(p_picture_paths, '{}'::text[]),
      updated_at = now()
  where id = p_event_id;

  select coalesce(nullif(profile.username, ''), 'A pal')
  into editor_name
  from public.profiles profile
  where profile.id = actor_id;
  editor_name := coalesce(editor_name, 'A pal');

  insert into public.notifications (recipient_id, event_id, kind, message)
  select attendee.user_id,
         event_row.id,
         'event_edited',
         editor_name || ' updated "' || trim(p_title) || '".'
  from public.planning_event_attendees attendee
  where attendee.event_id = event_row.id
    and attendee.user_id <> actor_id;
end;
$$;

create or replace function public.respond_to_planning_event(
  p_event_id uuid,
  p_response text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  event_row public.planning_events%rowtype;
  current_response text;
  responder_name text;
begin
  if p_response is null or p_response not in ('accepted', 'thinking', 'declined') then
    raise exception 'Choose Accept, Thinking, or Decline.';
  end if;

  select * into event_row
  from public.planning_events
  where id = p_event_id and published_at is not null;
  if not found then
    raise exception 'This event invitation is unavailable.';
  end if;
  if event_row.created_by = actor_id then
    raise exception 'The event creator does not need to respond.';
  end if;

  select response into current_response
  from public.planning_event_attendees
  where event_id = p_event_id and user_id = actor_id
  for update;
  if not found then
    raise exception 'You are not invited to this event.';
  end if;
  if current_response = p_response then
    return current_response;
  end if;

  update public.planning_event_attendees
  set response = p_response, responded_at = now()
  where event_id = p_event_id and user_id = actor_id;

  select coalesce(nullif(profile.username, ''), 'A pal')
  into responder_name
  from public.profiles profile
  where profile.id = actor_id;
  responder_name := coalesce(responder_name, 'A pal');

  insert into public.notifications (recipient_id, event_id, kind, message)
  select attendee.user_id,
         p_event_id,
         'event_response',
         responder_name || ' responded "' || p_response || '" to "' || event_row.title || '".'
  from public.planning_event_attendees attendee
  where attendee.event_id = p_event_id
    and attendee.user_id <> actor_id;

  return p_response;
end;
$$;

create or replace function public.save_planning_event_review(
  p_event_id uuid,
  p_rating smallint,
  p_comment text,
  p_picture_paths text[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  event_row public.planning_events%rowtype;
  reviewer_name text;
  is_new_review boolean;
begin
  select * into event_row
  from public.planning_events
  where id = p_event_id and published_at is not null;
  if not found then
    raise exception 'This event is unavailable for review.';
  end if;
  if not public.is_planning_event_complete(
    event_row.event_date,
    event_row.all_day,
    event_row.end_time,
    event_row.time_zone
  ) then
    raise exception 'Reviews are available after the event is over.';
  end if;
  if not exists (
    select 1
    from public.planning_event_attendees attendee
    where attendee.event_id = p_event_id
      and attendee.user_id = actor_id
      and attendee.response = 'accepted'
  ) then
    raise exception 'Only accepted attendees can review this event.';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'Choose a rating from 1 to 5.';
  end if;
  if p_comment is not null and char_length(p_comment) > 2000 then
    raise exception 'Review comments can be up to 2,000 characters.';
  end if;
  if cardinality(coalesce(p_picture_paths, '{}'::text[])) > 3
    or exists (
      select 1
      from unnest(coalesce(p_picture_paths, '{}'::text[])) as picture_path(path)
      where picture_path.path is null or picture_path.path !~ (
        '^' || p_event_id::text || '/' || actor_id::text || '/review/[^/]+$'
      )
    ) then
    raise exception 'Choose up to 3 valid review pictures.';
  end if;

  select not exists (
    select 1 from public.planning_event_reviews review
    where review.event_id = p_event_id and review.reviewer_id = actor_id
  )
  into is_new_review;

  insert into public.planning_event_reviews (
    event_id, reviewer_id, rating, comment, picture_paths
  )
  values (
    p_event_id,
    actor_id,
    p_rating,
    coalesce(p_comment, ''),
    coalesce(p_picture_paths, '{}'::text[])
  )
  on conflict (event_id, reviewer_id) do update
  set rating = excluded.rating,
      comment = excluded.comment,
      picture_paths = excluded.picture_paths,
      updated_at = now();

  if is_new_review then
    select coalesce(nullif(profile.username, ''), 'A pal')
    into reviewer_name
    from public.profiles profile
    where profile.id = actor_id;
    reviewer_name := coalesce(reviewer_name, 'A pal');

    insert into public.notifications (recipient_id, event_id, kind, message)
    select attendee.user_id,
           p_event_id,
           'event_review',
           reviewer_name || ' left a review for "' || event_row.title || '".'
    from public.planning_event_attendees attendee
    where attendee.event_id = p_event_id
      and attendee.user_id <> actor_id;
  end if;
end;
$$;

create or replace function public.delete_planning_event_draft(p_event_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.planning_events
  where id = p_event_id
    and created_by = (select auth.uid())
    and published_at is null;
end;
$$;

revoke all on function public.can_view_planning_event(uuid) from public, anon;
revoke all on function public.is_planning_event_complete(date, boolean, time, text) from public, anon;
revoke all on function public.can_view_planning_image(text) from public, anon;
revoke all on function public.can_upload_planning_image(text, text, text) from public, anon;
revoke all on function public.can_delete_planning_image(text, text, text) from public, anon;
grant execute on function public.can_view_planning_event(uuid) to authenticated;
grant execute on function public.is_planning_event_complete(date, boolean, time, text) to authenticated;
grant execute on function public.can_view_planning_image(text) to authenticated;
grant execute on function public.can_upload_planning_image(text, text, text) to authenticated;
grant execute on function public.can_delete_planning_image(text, text, text) to authenticated;

revoke all on function public.create_planning_event(uuid, text, date, boolean, time, time, text, text, text)
  from public, anon;
revoke all on function public.set_planning_event_pictures(uuid, text[]) from public, anon;
revoke all on function public.publish_planning_event(uuid) from public, anon;
revoke all on function public.update_planning_event(uuid, text, date, boolean, time, time, text, text, text, text[])
  from public, anon;
revoke all on function public.respond_to_planning_event(uuid, text) from public, anon;
revoke all on function public.save_planning_event_review(uuid, smallint, text, text[]) from public, anon;
revoke all on function public.delete_planning_event_draft(uuid) from public, anon;
grant execute on function public.create_planning_event(uuid, text, date, boolean, time, time, text, text, text)
  to authenticated;
grant execute on function public.set_planning_event_pictures(uuid, text[]) to authenticated;
grant execute on function public.publish_planning_event(uuid) to authenticated;
grant execute on function public.update_planning_event(uuid, text, date, boolean, time, time, text, text, text, text[])
  to authenticated;
grant execute on function public.respond_to_planning_event(uuid, text) to authenticated;
grant execute on function public.save_planning_event_review(uuid, smallint, text, text[]) to authenticated;
grant execute on function public.delete_planning_event_draft(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'planning-event-images',
  'planning-event-images',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Event participants can read event pictures" on storage.objects;
create policy "Event participants can read event pictures"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'planning-event-images'
    and public.can_view_planning_image(split_part(name, '/', 1))
  );

drop policy if exists "Event creators and reviewers can upload pictures" on storage.objects;
create policy "Event creators and reviewers can upload pictures"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'planning-event-images'
    and public.can_upload_planning_image(
      split_part(name, '/', 1),
      split_part(name, '/', 2),
      split_part(name, '/', 3)
    )
  );

drop policy if exists "Picture owners can delete event pictures" on storage.objects;
create policy "Picture owners can delete event pictures"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'planning-event-images'
    and public.can_delete_planning_image(
      split_part(name, '/', 1),
      split_part(name, '/', 2),
      split_part(name, '/', 3)
    )
  );

commit;
