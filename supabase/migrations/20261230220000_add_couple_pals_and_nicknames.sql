begin;

alter table public.groups
  add column if not exists kind text not null default 'group';
alter table public.groups
  alter column name drop not null;
alter table public.groups
  drop constraint if exists groups_name_check;
alter table public.groups
  drop constraint if exists groups_kind_name_check;
alter table public.groups
  add constraint groups_kind_name_check
  check (
    (kind = 'couple' and name is null)
    or (
      kind = 'group'
      and name is not null
      and char_length(trim(name)) between 1 and 60
    )
  );

create table if not exists public.couple_nicknames (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  nickname text not null check (char_length(trim(nickname)) between 1 and 40),
  primary key (group_id, user_id)
);

alter table public.group_members enable row level security;
alter table public.profiles enable row level security;
alter table public.couple_nicknames enable row level security;

drop policy if exists "Group members can read memberships" on public.group_members;
create policy "Group members can read memberships"
  on public.group_members
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (
      public.is_group_member(group_id)
      and exists (
        select 1
        from public.groups pal
        where pal.id = group_members.group_id
          and pal.kind = 'couple'
      )
    )
  );

drop policy if exists "Group members can read each other's profiles" on public.profiles;
create policy "Group members can read each other's profiles"
  on public.profiles
  for select
  to authenticated
  using (
    (select auth.uid()) = id
    or exists (
      select 1
      from public.group_members member
      where member.user_id = profiles.id
        and public.is_group_member(member.group_id)
    )
  );

drop policy if exists "Users can manage their own couple nicknames" on public.couple_nicknames;
create policy "Users can manage their own couple nicknames"
  on public.couple_nicknames
  for all
  to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.groups pal
      where pal.id = couple_nicknames.group_id
        and pal.kind = 'couple'
        and public.is_group_member(pal.id)
    )
  )
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.groups pal
      where pal.id = couple_nicknames.group_id
        and pal.kind = 'couple'
        and public.is_group_member(pal.id)
    )
  );

revoke all on public.couple_nicknames from anon, authenticated;
grant select, insert, update, delete on public.couple_nicknames to authenticated;
grant all on public.couple_nicknames to service_role;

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
  inviter_email text;
  invitee_name text;
  inviter_name text;
  pal_kind text;
  pal_name text;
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

  select kind, name
  into pal_kind, pal_name
  from public.groups
  where id = invitation.group_id;

  select email
  into inviter_email
  from auth.users
  where id = invitation.inviter_id;

  select coalesce(
    (
      select nullif(profile.username, '')
      from public.profiles profile
      where profile.id = p_user_id
    ),
    split_part(invitee_email, '@', 1)
  )
  into invitee_name;

  select coalesce(
    (
      select nullif(profile.username, '')
      from public.profiles profile
      where profile.id = invitation.inviter_id
    ),
    split_part(inviter_email, '@', 1)
  )
  into inviter_name;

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
    case
      when pal_kind = 'couple' then invitee_name || ' ' || p_decision || ' your couple invitation.'
      else invitee_name || ' ' || p_decision || ' your invitation to "' || pal_name || '".'
    end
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
      case
        when pal_kind = 'couple' then 'You are now pals with ' || inviter_name || '.'
        else 'You joined "' || pal_name || '".'
      end
    );
  end if;

  return jsonb_build_object(
    'group_id', invitation.group_id,
    'status', p_decision,
    'kind', pal_kind
  );
end;
$$;

commit;
