begin;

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

delete from public.planning_event_reviews;
delete from public.planning_event_attendees;
delete from public.notifications;
delete from public.pal_messages;
delete from public.planning_event_deletion_cleanup;
delete from public.couple_nicknames;
delete from public.group_invitations;
delete from public.group_members;
delete from public.planning_events;
delete from public.groups;

delete from auth.users;

commit;
