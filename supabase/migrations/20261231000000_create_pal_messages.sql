begin;

create table if not exists public.pal_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  sender_name text not null,
  recipient_label text not null,
  body text not null check (char_length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);

alter table public.notifications
  add column if not exists message_id uuid
  references public.pal_messages (id) on delete cascade;

alter table public.notifications
  drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check
  check (kind in ('group_invite', 'group_invite_sent', 'group_invite_response', 'pal_message'));

create index if not exists pal_messages_group_created_idx
  on public.pal_messages (group_id, created_at desc);
create index if not exists notifications_recipient_message_idx
  on public.notifications (recipient_id, message_id);

alter table public.pal_messages enable row level security;

drop policy if exists "Pal members can read messages" on public.pal_messages;
create policy "Pal members can read messages"
  on public.pal_messages
  for select
  to authenticated
  using (public.is_group_member(group_id));

revoke all on public.pal_messages from anon, authenticated;
grant select on public.pal_messages to authenticated;
grant all on public.pal_messages to service_role;

commit;
