-- Destructive reset: rerunning this script clears all groups, memberships,
-- invitations, and notifications while preserving dependent policies.
create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 60),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table if not exists public.group_invitations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  inviter_id uuid not null references auth.users (id) on delete cascade,
  invitee_email text not null,
  invitee_user_id uuid not null references auth.users (id) on delete cascade,
  token_hash text not null unique,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  invitation_id uuid references public.group_invitations (id) on delete cascade,
  kind text not null
    check (kind in ('group_invite', 'group_invite_sent', 'group_invite_response')),
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists group_members_user_id_idx on public.group_members (user_id);
create index if not exists group_invitations_invitee_status_idx
  on public.group_invitations (invitee_user_id, status);
create index if not exists notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);

truncate table
  public.notifications,
  public.group_invitations,
  public.group_members,
  public.groups;

alter table public.group_invitations
  alter column invitee_user_id set not null,
  drop column if exists email_status;
alter table public.group_invitations
  drop constraint if exists group_invitations_invitee_user_id_fkey;
alter table public.group_invitations
  add constraint group_invitations_invitee_user_id_fkey
  foreign key (invitee_user_id) references auth.users (id) on delete cascade;

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_invitations enable row level security;
alter table public.notifications enable row level security;

create or replace function public.is_group_member(target_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members member
    where member.group_id = target_group_id
      and member.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_group_member(uuid) from public, anon;
grant execute on function public.is_group_member(uuid) to authenticated;

drop policy if exists "Group members can read their groups" on public.groups;
drop policy if exists "Group members can read memberships" on public.group_members;
drop policy if exists "Inviters and invitees can read invitations" on public.group_invitations;
drop policy if exists "Users can read their notifications" on public.notifications;
drop policy if exists "Users can mark their notifications read" on public.notifications;

create policy "Group members can read their groups"
  on public.groups
  for select
  to authenticated
  using (public.is_group_member(id));

create policy "Group members can read memberships"
  on public.group_members
  for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Inviters and invitees can read invitations"
  on public.group_invitations
  for select
  to authenticated
  using (
    inviter_id = (select auth.uid())
    or invitee_user_id = (select auth.uid())
  );

create policy "Users can read their notifications"
  on public.notifications
  for select
  to authenticated
  using (recipient_id = (select auth.uid()));

create policy "Users can mark their notifications read"
  on public.notifications
  for update
  to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

revoke all on public.groups, public.group_members, public.group_invitations, public.notifications
  from anon, authenticated;
grant select on public.groups, public.group_members, public.group_invitations, public.notifications
  to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant all on public.groups, public.group_members, public.group_invitations, public.notifications
  to service_role;
grant select on public.profiles to service_role;

create or replace function public.respond_to_group_invitation(
  p_invitation_id uuid,
  p_user_id uuid,
  p_decision text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  invitation public.group_invitations%rowtype;
  invitee_email text;
  invitee_name text;
  group_name text;
begin
  if p_decision not in ('accepted', 'declined') then
    raise exception 'Invalid invitation response';
  end if;

  select *
  into invitation
  from public.group_invitations
  where id = p_invitation_id
  for update;

  if not found or invitation.status <> 'pending' then
    raise exception 'This invitation is no longer pending';
  end if;

  select email
  into invitee_email
  from auth.users
  where id = p_user_id;

  if invitee_email is null
    or lower(invitee_email) <> lower(invitation.invitee_email) then
    raise exception 'This invitation was sent to a different email address';
  end if;

  select name
  into group_name
  from public.groups
  where id = invitation.group_id;

  select coalesce(
    (
      select nullif(profile.username, '')
      from public.profiles profile
      where profile.id = p_user_id
    ),
    split_part(invitee_email, '@', 1)
  )
  into invitee_name;

  update public.group_invitations
  set
    status = p_decision,
    invitee_user_id = p_user_id,
    responded_at = now()
  where id = p_invitation_id;

  if p_decision = 'accepted' then
    insert into public.group_members (group_id, user_id, role)
    values (invitation.group_id, p_user_id, 'member')
    on conflict (group_id, user_id) do nothing;
  end if;

  insert into public.notifications (
    recipient_id,
    invitation_id,
    kind,
    message
  )
  values (
    invitation.inviter_id,
    invitation.id,
    'group_invite_response',
    invitee_name || ' ' || p_decision || ' your invitation to "' || group_name || '".'
  );

  if p_decision = 'accepted' then
    insert into public.notifications (
      recipient_id,
      invitation_id,
      kind,
      message
    )
    values (
      p_user_id,
      invitation.id,
      'group_invite_response',
      'You joined "' || group_name || '".'
    );
  end if;

  return jsonb_build_object('group_id', invitation.group_id, 'status', p_decision);
end;
$$;

revoke all on function public.respond_to_group_invitation(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.respond_to_group_invitation(uuid, uuid, text)
  to service_role;
