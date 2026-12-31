import { supabase } from './auth'

export type PalType = 'couple' | 'group'

export type PlanningGroup = {
  id: string
  name: string | null
  kind: PalType
  created_at: string
  partnerUsername: string | null
  partnerNickname: string | null
}

export type AppNotification = {
  id: string
  message: string
  created_at: string
  read_at: string | null
  invitation_id: string | null
  message_id: string | null
}

export type PalMessage = {
  id: string
  group_id: string
  sender_id: string
  sender_name: string
  recipient_label: string
  body: string
  created_at: string
}

export type PendingInvitation = {
  id: string
  status: string
  invitee_user_id: string | null
}

export type HomeData = {
  groups: PlanningGroup[]
  notifications: AppNotification[]
  pendingInvitations: PendingInvitation[]
  unreadCount: number
  unreadMailCountByGroup: Record<string, number>
}

function getClient() {
  if (!supabase) throw new Error('Authentication is not configured.')
  return supabase
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function getPalDisplayName(pal: PlanningGroup) {
  if (pal.kind === 'couple') {
    return pal.partnerNickname?.trim() || pal.partnerUsername?.trim() || 'Waiting for your pal'
  }

  return pal.name ?? 'Unnamed pals'
}

export async function loadHomeData(userId: string): Promise<HomeData> {
  const client = getClient()
  const { data: memberships, error: membershipError } = await client
    .from('group_members')
    .select('group_id')
    .eq('user_id', userId)

  if (membershipError) throw membershipError

  const groupIds = [...new Set((memberships ?? []).map((membership) => membership.group_id))]
  let groups: PlanningGroup[] = []
  if (groupIds.length > 0) {
    const { data: groupRows, error: groupError } = await client
      .from('groups')
      .select('id, name, kind, created_at')
      .in('id', groupIds)
      .order('created_at', { ascending: false })

    if (groupError) throw groupError

    const coupleGroupIds = (groupRows ?? [])
      .filter((group) => group.kind === 'couple')
      .map((group) => group.id)
    const coupleGroupIdSet = new Set(coupleGroupIds)
    const { data: groupMembers, error: groupMembersError } = await client
      .from('group_members')
      .select('group_id, user_id')
      .in('group_id', groupIds)

    if (groupMembersError) throw groupMembersError

    const partnerIds = [...new Set(
      (groupMembers ?? [])
        .filter((member) => member.user_id !== userId && coupleGroupIdSet.has(member.group_id))
        .map((member) => member.user_id),
    )]
    let partnerProfiles: { id: string; username: string | null }[] = []
    if (partnerIds.length > 0) {
      const { data, error } = await client
        .from('profiles')
        .select('id, username')
        .in('id', partnerIds)

      if (error) throw error
      partnerProfiles = data ?? []
    }

    let coupleNicknames: { group_id: string; nickname: string }[] = []
    if (coupleGroupIds.length > 0) {
      const { data, error } = await client
        .from('couple_nicknames')
        .select('group_id, nickname')
        .eq('user_id', userId)
        .in('group_id', coupleGroupIds)

      if (error) throw error
      coupleNicknames = data ?? []
    }

    const partnerIdByGroupId = new Map(
      (groupMembers ?? [])
        .filter((member) => member.user_id !== userId && coupleGroupIdSet.has(member.group_id))
        .map((member) => [member.group_id, member.user_id]),
    )
    const usernameById = new Map(partnerProfiles.map((profile) => [profile.id, profile.username]))
    const nicknameByGroupId = new Map(coupleNicknames.map((nickname) => [nickname.group_id, nickname.nickname]))

    groups = (groupRows ?? []).map((group) => ({
      ...group,
      partnerUsername: usernameById.get(partnerIdByGroupId.get(group.id) ?? '') ?? null,
      partnerNickname: nicknameByGroupId.get(group.id) ?? null,
    })) as PlanningGroup[]
  }

  const { data: notifications, error: notificationError } = await client
    .from('notifications')
    .select('id, message, created_at, read_at, invitation_id, message_id')
    .eq('recipient_id', userId)
    .order('created_at', { ascending: false })
    .limit(50)

  if (notificationError) throw notificationError

  const { count: unreadCount, error: unreadCountError } = await client
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('recipient_id', userId)
    .is('read_at', null)

  if (unreadCountError) throw unreadCountError

  const { data: unreadMailNotifications, error: unreadMailError } = await client
    .from('notifications')
    .select('message_id')
    .eq('recipient_id', userId)
    .eq('kind', 'pal_message')
    .is('read_at', null)

  if (unreadMailError) throw unreadMailError

  const unreadMailMessageIds = [...new Set(
    (unreadMailNotifications ?? [])
      .map((notification) => notification.message_id)
      .filter((id): id is string => typeof id === 'string'),
  )]
  const unreadMailCountByGroup: Record<string, number> = {}
  if (unreadMailMessageIds.length > 0) {
    const { data: unreadMailMessages, error: unreadMailMessagesError } = await client
      .from('pal_messages')
      .select('id, group_id')
      .in('id', unreadMailMessageIds)

    if (unreadMailMessagesError) throw unreadMailMessagesError

    for (const message of unreadMailMessages ?? []) {
      unreadMailCountByGroup[message.group_id] = (unreadMailCountByGroup[message.group_id] ?? 0) + 1
    }
  }

  const invitationIds = [...new Set(
    (notifications ?? [])
      .map((notification) => notification.invitation_id)
      .filter((id): id is string => typeof id === 'string'),
  )]
  let pendingInvitations: PendingInvitation[] = []
  if (invitationIds.length > 0) {
    const { data, error } = await client
      .from('group_invitations')
      .select('id, status, invitee_user_id')
      .eq('invitee_user_id', userId)
      .eq('status', 'pending')
      .in('id', invitationIds)

    if (error) throw error
    pendingInvitations = data ?? []
  }

  return {
    groups: groups as PlanningGroup[],
    notifications: (notifications ?? []) as AppNotification[],
    pendingInvitations: pendingInvitations as PendingInvitation[],
    unreadCount: unreadCount ?? 0,
    unreadMailCountByGroup,
  }
}

export async function loadPalMessages(groupId: string): Promise<PalMessage[]> {
  const { data, error } = await getClient()
    .from('pal_messages')
    .select('id, group_id, sender_id, sender_name, recipient_label, body, created_at')
    .eq('group_id', groupId)
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) throw error
  return ((data ?? []).reverse()) as PalMessage[]
}

async function invokeFunction(name: string, body: Record<string, unknown>) {
  const { data, error } = await getClient().functions.invoke(name, { body })
  if (error) {
    if (error.context instanceof Response) {
      let responseBody: unknown
      try {
        responseBody = await error.context.json()
      } catch {
        throw new Error(error.message)
      }

      if (
        typeof responseBody === 'object'
        && responseBody !== null
        && 'error' in responseBody
        && typeof responseBody.error === 'string'
      ) {
        throw new Error(responseBody.error)
      }
    }
    throw new Error(error.message)
  }
  if (!isRecord(data)) {
    throw new Error('The service returned an invalid response.')
  }
  return data
}

export async function createGroupInvites(palType: PalType, groupName: string, emails: string[]) {
  const data = await invokeFunction('create-group-invites', { palType, groupName, emails })
  if (typeof data.groupId !== 'string') {
    throw new Error('The invitation service returned no group ID.')
  }
  return data.groupId
}

export async function sendPalMessage(groupId: string, body: string) {
  const data = await invokeFunction('send-pal-message', { groupId, body })
  if (typeof data.messageId !== 'string') {
    throw new Error('The mail service returned no message ID.')
  }
}

export async function markPalMessagesRead(userId: string, messageIds: string[]) {
  if (messageIds.length === 0) return

  const { error } = await getClient()
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('recipient_id', userId)
    .eq('kind', 'pal_message')
    .in('message_id', messageIds)
    .is('read_at', null)

  if (error) throw error
}

export async function saveCoupleNickname(groupId: string, userId: string, nickname: string) {
  const client = getClient()
  const trimmedNickname = nickname.trim()

  const result = trimmedNickname
    ? await client
      .from('couple_nicknames')
      .upsert(
        { group_id: groupId, user_id: userId, nickname: trimmedNickname },
        { onConflict: 'group_id,user_id' },
      )
    : await client
      .from('couple_nicknames')
      .delete()
      .eq('group_id', groupId)
      .eq('user_id', userId)

  if (result.error) throw result.error
}

export async function respondToInvitation(
  response: { invitationId: string } | { token: string },
  decision: 'accepted' | 'declined',
) {
  const data = await invokeFunction('respond-to-group-invitation', {
    ...response,
    decision,
  })
  if (typeof data.groupId !== 'string' || data.status !== decision) {
    throw new Error('The invitation service returned an invalid response.')
  }
}

export async function markNotificationsRead(userId: string, notificationIds: string[]) {
  if (notificationIds.length === 0) return

  const { error } = await getClient()
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('recipient_id', userId)
    .in('id', notificationIds)
    .is('read_at', null)

  if (error) throw error
}
