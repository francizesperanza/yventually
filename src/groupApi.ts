import { supabase } from './auth'

export type PalType = 'couple' | 'group'
export type EventRsvpStatus = 'pending' | 'thinking' | 'accepted' | 'declined'
export type EventResponse = Exclude<EventRsvpStatus, 'pending'>
export type PlanningEventResponseSummary = 'all_accepted' | 'mixed' | 'all_declined'
export type PlanningEventColor = 'yellow' | 'orange' | 'red' | 'green' | 'blue' | 'purple'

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
  kind: 'group_invite' | 'group_invite_sent' | 'group_invite_response' | 'pal_message'
    | 'event_invite' | 'event_response' | 'event_edited' | 'event_review' | 'event_deleted'
  invitation_id: string | null
  message_id: string | null
  event_id: string | null
  event_response: EventRsvpStatus | null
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
  planningEventsEnabled: boolean
}

export type PlanningEvent = {
  id: string
  group_id: string
  created_by: string
  title: string
  description: string
  event_date: string
  all_day: boolean
  start_time: string | null
  end_time: string | null
  time_zone: string
  color: PlanningEventColor
  location: string
  picture_paths: string[]
  picture_urls: (string | null)[]
  response: EventRsvpStatus
  response_summary: PlanningEventResponseSummary
  response_summary_text: string
}

export type PlanningEventReview = {
  event_id: string
  reviewer_id: string
  reviewer_name: string
  rating: number
  comment: string
  picture_paths: string[]
  picture_urls: (string | null)[]
  created_at: string
  updated_at: string
}

export function summarizePlanningEventResponses(
  attendees: { user_id: string; response: EventRsvpStatus }[],
  creatorId: string,
): PlanningEventResponseSummary {
  const inviteeResponses = attendees
    .filter((attendee) => attendee.user_id !== creatorId)
    .map((attendee) => attendee.response)

  if (inviteeResponses.length === 0 || inviteeResponses.every((response) => response === 'accepted')) {
    return 'all_accepted'
  }
  if (inviteeResponses.every((response) => response === 'declined')) {
    return 'all_declined'
  }
  return 'mixed'
}

export function describePlanningEventResponses(
  attendees: { user_id: string; response: EventRsvpStatus }[],
  creatorId: string,
  attendeeNameById: ReadonlyMap<string, string>,
): string {
  const invitees = attendees.filter((attendee) => attendee.user_id !== creatorId)
  if (invitees.length === 0 || invitees.every((attendee) => attendee.response === 'accepted')) {
    return 'Everyone accepted'
  }

  return invitees.map((attendee) => {
    const name = attendeeNameById.get(attendee.user_id) ?? 'A pal'
    if (attendee.response === 'accepted') return `${name} accepted`
    if (attendee.response === 'thinking') return `${name} is still thinking`
    if (attendee.response === 'declined') return `${name} declined`
    return `${name} has not responded`
  }).join(', ')
}

export function isPlanningEventComplete(
  event: Pick<PlanningEvent, 'event_date' | 'all_day' | 'end_time' | 'time_zone'>,
  now = new Date(),
) {
  const parts = new Map(
    new Intl.DateTimeFormat('en-US', {
      timeZone: event.time_zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now).map(({ type, value }) => [type, value]),
  )
  const localDate = `${parts.get('year')}-${parts.get('month')}-${parts.get('day')}`

  if (event.event_date < localDate) return true
  if (event.event_date > localDate || event.all_day || !event.end_time) return false

  const localTime = `${parts.get('hour')}:${parts.get('minute')}`
  return event.end_time.slice(0, 5) <= localTime
}

function getClient() {
  if (!supabase) throw new Error('Authentication is not configured.')
  return supabase
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isMissingEventIdColumn(error: { code: string; message: string }) {
  return (error.code === '42703' || error.code === 'PGRST204')
    && error.message.toLowerCase().includes('event_id')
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
  const groupRowsPromise = (async () => {
    if (groupIds.length === 0) return []

    const { data, error } = await client
      .from('groups')
      .select('id, name, kind, created_at')
      .in('id', groupIds)
      .order('created_at', { ascending: false })
    if (error) throw error
    return data ?? []
  })()

  const notificationFields = 'id, kind, message, created_at, read_at, invitation_id, message_id'
  const notificationsPromise = (async (): Promise<{
    notifications: Omit<AppNotification, 'event_response'>[]
    planningEventsEnabled: boolean
  }> => {
    const { data, error } = await client
      .from('notifications')
      .select(`${notificationFields}, event_id`)
      .eq('recipient_id', userId)
      .order('created_at', { ascending: false })
      .limit(50)

    if (!error) {
      return {
        notifications: (data ?? []) as Omit<AppNotification, 'event_response'>[],
        planningEventsEnabled: true,
      }
    }
    if (!isMissingEventIdColumn(error)) throw error

    const { data: legacyRows, error: legacyError } = await client
      .from('notifications')
      .select(notificationFields)
      .eq('recipient_id', userId)
      .order('created_at', { ascending: false })
      .limit(50)

    if (legacyError) throw legacyError
    return {
      notifications: (legacyRows ?? []).map((notification) => ({
        ...notification,
        event_id: null,
      })) as Omit<AppNotification, 'event_response'>[],
      planningEventsEnabled: false,
    }
  })()

  const unreadCountPromise = (async () => {
    const { count, error } = await client
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', userId)
      .is('read_at', null)

    if (error) throw error
    return count ?? 0
  })()

  const unreadMailNotificationsPromise = (async () => {
    const { data, error } = await client
      .from('notifications')
      .select('message_id')
      .eq('recipient_id', userId)
      .eq('kind', 'pal_message')
      .is('read_at', null)

    if (error) throw error
    return data ?? []
  })()

  const [groupRows, notificationResult, unreadCount, unreadMailNotifications] = await Promise.all([
    groupRowsPromise,
    notificationsPromise,
    unreadCountPromise,
    unreadMailNotificationsPromise,
  ])
  const notifications = notificationResult.notifications

  let groups: PlanningGroup[] = []
  if (groupIds.length > 0) {
    const coupleGroupIds = groupRows
      .filter((group) => group.kind === 'couple')
      .map((group) => group.id)
    const coupleGroupIdSet = new Set(coupleGroupIds)
    const [groupMembers, coupleNicknames] = await Promise.all([
      (async () => {
        const { data, error } = await client
          .from('group_members')
          .select('group_id, user_id')
          .in('group_id', groupIds)
        if (error) throw error
        return data ?? []
      })(),
      (async () => {
        if (coupleGroupIds.length === 0) return []
        const { data, error } = await client
          .from('couple_nicknames')
          .select('group_id, nickname')
          .eq('user_id', userId)
          .in('group_id', coupleGroupIds)
        if (error) throw error
        return data ?? []
      })(),
    ])

    const partnerIds = [...new Set(
      groupMembers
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

    const partnerIdByGroupId = new Map(
      groupMembers
        .filter((member) => member.user_id !== userId && coupleGroupIdSet.has(member.group_id))
        .map((member) => [member.group_id, member.user_id]),
    )
    const usernameById = new Map(partnerProfiles.map((profile) => [profile.id, profile.username]))
    const nicknameByGroupId = new Map(coupleNicknames.map((nickname) => [nickname.group_id, nickname.nickname]))

    groups = groupRows.map((group) => ({
      ...group,
      partnerUsername: usernameById.get(partnerIdByGroupId.get(group.id) ?? '') ?? null,
      partnerNickname: nicknameByGroupId.get(group.id) ?? null,
    })) as PlanningGroup[]
  }

  const eventIds = [...new Set(
    notifications
      .map((notification) => notification.event_id)
      .filter((id): id is string => typeof id === 'string'),
  )]
  const unreadMailMessageIds = [...new Set(
    unreadMailNotifications
      .map((notification) => notification.message_id)
      .filter((id): id is string => typeof id === 'string'),
  )]
  const invitationIds = [...new Set(
    notifications
      .map((notification) => notification.invitation_id)
      .filter((id): id is string => typeof id === 'string'),
  )]

  const [eventResponsesById, unreadMailCountByGroup, pendingInvitations] = await Promise.all([
    (async () => {
      if (eventIds.length === 0) return new Map<string, EventRsvpStatus>()
      const { data, error } = await client
        .from('planning_event_attendees')
        .select('event_id, response')
        .eq('user_id', userId)
        .in('event_id', eventIds)

      if (error) throw error
      return new Map(
        (data ?? []).map((attendee) => [attendee.event_id, attendee.response as EventRsvpStatus]),
      )
    })(),
    (async () => {
      const counts: Record<string, number> = {}
      if (unreadMailMessageIds.length === 0) return counts

      const { data, error } = await client
        .from('pal_messages')
        .select('id, group_id')
        .in('id', unreadMailMessageIds)
      if (error) throw error

      for (const message of data ?? []) {
        counts[message.group_id] = (counts[message.group_id] ?? 0) + 1
      }
      return counts
    })(),
    (async () => {
      if (invitationIds.length === 0) return []
      const { data, error } = await client
        .from('group_invitations')
        .select('id, status, invitee_user_id')
        .eq('invitee_user_id', userId)
        .eq('status', 'pending')
        .in('id', invitationIds)

      if (error) throw error
      return data ?? []
    })(),
  ])

  return {
    groups,
    notifications: notifications.map((notification) => ({
      ...notification,
      event_response: notification.event_id
        ? eventResponsesById.get(notification.event_id) ?? null
        : null,
    })) as AppNotification[],
    pendingInvitations: pendingInvitations as PendingInvitation[],
    unreadCount,
    unreadMailCountByGroup,
    planningEventsEnabled: notificationResult.planningEventsEnabled,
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

export async function deleteAllNotifications(userId: string) {
  const { error } = await getClient()
    .from('notifications')
    .delete()
    .eq('recipient_id', userId)

  if (error) throw error
}

const PLANNING_IMAGE_BUCKET = 'planning-event-images'
const MAX_PLANNING_IMAGE_SIZE = 5 * 1024 * 1024
const ALLOWED_PLANNING_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

export type PlanningEventInput = {
  groupId: string
  title: string
  description: string
  eventDate: string
  allDay: boolean
  startTime: string | null
  endTime: string | null
  timeZone: string
  color: PlanningEventColor
  location: string
  pictureFiles: File[]
}

function validatePlanningPictures(files: File[], preservedCount = 0) {
  if (files.length + preservedCount > 3) {
    throw new Error('Events and reviews can have up to 3 pictures.')
  }

  for (const file of files) {
    if (!ALLOWED_PLANNING_IMAGE_TYPES.has(file.type)) {
      throw new Error('Use JPG, PNG, or WebP pictures.')
    }
    if (file.size > MAX_PLANNING_IMAGE_SIZE) {
      throw new Error('Each picture must be 5 MB or smaller.')
    }
  }
}

function getImageExtension(file: File) {
  switch (file.type) {
    case 'image/jpeg':
      return 'jpg'
    case 'image/png':
      return 'png'
    case 'image/webp':
      return 'webp'
    default:
      throw new Error('Use JPG, PNG, or WebP pictures.')
  }
}

async function uploadPlanningPictures(
  eventId: string,
  userId: string,
  category: 'event' | 'review',
  files: File[],
) {
  const client = getClient()
  const uploadedPaths: string[] = []

  try {
    for (const file of files) {
      const path = `${eventId}/${userId}/${category}/${crypto.randomUUID()}.${getImageExtension(file)}`
      const { error } = await client.storage
        .from(PLANNING_IMAGE_BUCKET)
        .upload(path, file, { contentType: file.type, upsert: false })

      if (error) throw error
      uploadedPaths.push(path)
    }
  } catch (error) {
    if (uploadedPaths.length > 0) {
      const { error: cleanupError } = await client.storage
        .from(PLANNING_IMAGE_BUCKET)
        .remove(uploadedPaths)
      if (cleanupError) {
        console.error('Unable to clean up partially uploaded event pictures:', cleanupError.message)
      }
    }
    throw error
  }

  return uploadedPaths
}

async function removePlanningPictures(paths: string[]) {
  if (paths.length === 0) return

  const { error } = await getClient().storage
    .from(PLANNING_IMAGE_BUCKET)
    .remove(paths)
  if (error) throw error
}

async function createPlanningPictureUrls(paths: string[]) {
  if (paths.length === 0) return []

  const { data, error } = await getClient().storage
    .from(PLANNING_IMAGE_BUCKET)
    .createSignedUrls(paths, 60 * 60)
  if (error) throw error

  const urlsByPath = new Map<string, string>()
  for (const picture of data ?? []) {
    if (typeof picture.path === 'string' && typeof picture.signedUrl === 'string') {
      urlsByPath.set(picture.path, picture.signedUrl)
    }
  }
  return paths.map((path) => {
    return urlsByPath.get(path) ?? null
  })
}

function getEventRpcInput(input: PlanningEventInput) {
  return {
    p_title: input.title.trim(),
    p_description: input.description.trim(),
    p_event_date: input.eventDate,
    p_all_day: input.allDay,
    p_start_time: input.allDay ? null : input.startTime,
    p_end_time: input.allDay ? null : input.endTime,
    p_time_zone: input.timeZone,
    p_color: input.color,
    p_location: input.location.trim(),
  }
}

export async function loadPlanningEvents(
  groupId: string,
  userId: string,
  startDate: string,
  endDate: string,
): Promise<PlanningEvent[]> {
  const client = getClient()
  const { data, error } = await client
    .from('planning_events')
    .select('id, group_id, created_by, title, description, event_date, all_day, start_time, end_time, time_zone, color, location, picture_paths')
    .eq('group_id', groupId)
    .not('published_at', 'is', null)
    .gte('event_date', startDate)
    .lte('event_date', endDate)
    .order('event_date')

  if (error) throw error
  const rows = data ?? []
  if (rows.length === 0) return []

  const { data: attendees, error: attendeeError } = await client
    .from('planning_event_attendees')
    .select('event_id, user_id, response')
    .in('event_id', rows.map((event) => event.id))

  if (attendeeError) throw attendeeError
  const attendeeRows = attendees ?? []
  const attendeeUserIds = [...new Set(attendeeRows.map((attendee) => attendee.user_id))]
  const attendeeNameById = new Map<string, string>()
  if (attendeeUserIds.length > 0) {
    const { data: profiles, error: profileError } = await client
      .from('profiles')
      .select('id, username')
      .in('id', attendeeUserIds)

    if (profileError) throw profileError
    for (const profile of profiles ?? []) {
      attendeeNameById.set(profile.id, profile.username?.trim() || 'A pal')
    }
  }

  const responseByEvent = new Map(
    attendeeRows
      .filter((attendee) => attendee.user_id === userId)
      .map((attendee) => [attendee.event_id, attendee.response as EventRsvpStatus]),
  )
  const visibleRows = rows.filter((event) => (
    event.created_by === userId
    || responseByEvent.get(event.id) === 'accepted'
    || responseByEvent.get(event.id) === 'thinking'
  ))
  const allPicturePaths = visibleRows.flatMap((event) => event.picture_paths)
  const allPictureUrls = await createPlanningPictureUrls(allPicturePaths)
  let imageUrlIndex = 0

  return visibleRows.map((event) => {
    const pictureUrls = allPictureUrls.slice(
      imageUrlIndex,
      imageUrlIndex + event.picture_paths.length,
    )
    imageUrlIndex += event.picture_paths.length
    return {
      ...event,
      picture_paths: event.picture_paths ?? [],
      picture_urls: pictureUrls,
      response: responseByEvent.get(event.id) ?? 'accepted',
      response_summary: summarizePlanningEventResponses(
        attendeeRows.filter((attendee) => attendee.event_id === event.id),
        event.created_by,
      ),
      response_summary_text: describePlanningEventResponses(
        attendeeRows.filter((attendee) => attendee.event_id === event.id),
        event.created_by,
        attendeeNameById,
      ),
    } as PlanningEvent
  })
}

export async function createPlanningEvent(input: PlanningEventInput, userId: string) {
  validatePlanningPictures(input.pictureFiles)
  const client = getClient()
  const { data: eventId, error: createError } = await client.rpc('create_planning_event_with_description', {
    p_group_id: input.groupId,
    ...getEventRpcInput(input),
  })
  if (createError) throw createError
  if (typeof eventId !== 'string') throw new Error('The event service returned no event ID.')

  let picturePaths: string[] = []
  try {
    picturePaths = await uploadPlanningPictures(eventId, userId, 'event', input.pictureFiles)
    if (picturePaths.length > 0) {
      const { error } = await client.rpc('set_planning_event_pictures', {
        p_event_id: eventId,
        p_picture_paths: picturePaths,
      })
      if (error) throw error
    }

    const { error: publishError } = await client.rpc('publish_planning_event', {
      p_event_id: eventId,
    })
    if (publishError) throw publishError
  } catch (error) {
    const cleanupMessages: string[] = []
    try {
      await removePlanningPictures(picturePaths)
    } catch (cleanupError) {
      cleanupMessages.push(
        cleanupError instanceof Error ? cleanupError.message : 'Unable to remove uploaded pictures.',
      )
    }
    try {
      const { error: deleteError } = await client.rpc('delete_planning_event_draft', {
        p_event_id: eventId,
      })
      if (deleteError) throw deleteError
    } catch (cleanupError) {
      cleanupMessages.push(
        cleanupError instanceof Error ? cleanupError.message : 'Unable to remove the event draft.',
      )
    }
    if (cleanupMessages.length > 0) {
      const originalMessage = error instanceof Error ? error.message : 'Unable to publish this event.'
      throw new Error(`${originalMessage} Cleanup also failed: ${cleanupMessages.join('; ')}`)
    }
    throw error
  }
}

export async function updatePlanningEvent(
  event: PlanningEvent,
  input: PlanningEventInput,
  userId: string,
  preservedPicturePaths: string[],
) {
  validatePlanningPictures(input.pictureFiles, preservedPicturePaths.length)
  const client = getClient()
  const newPicturePaths = await uploadPlanningPictures(
    event.id,
    userId,
    'event',
    input.pictureFiles,
  )
  const picturePaths = [...preservedPicturePaths, ...newPicturePaths]

  const { error } = await client.rpc('update_planning_event_with_description', {
    p_event_id: event.id,
    ...getEventRpcInput(input),
    p_picture_paths: picturePaths,
  })
  if (error) {
    try {
      await removePlanningPictures(newPicturePaths)
    } catch (cleanupError) {
      const message = cleanupError instanceof Error ? cleanupError.message : 'Unable to remove uploaded pictures.'
      throw new Error(`${error.message} Picture cleanup also failed: ${message}`)
    }
    throw error
  }

  const removedPaths = event.picture_paths.filter((path) => !picturePaths.includes(path))
  try {
    await removePlanningPictures(removedPaths)
  } catch (cleanupError) {
    const message = cleanupError instanceof Error ? cleanupError.message : 'Unable to remove old pictures.'
    throw new Error(`Event details were saved, but old pictures could not be removed: ${message}`)
  }
}

export async function loadPlanningEventDeletionPicturePaths(
  eventId: string,
  userId: string,
): Promise<string[]> {
  const client = getClient()
  const { data: event, error: eventError } = await client
    .from('planning_events')
    .select('created_by, picture_paths')
    .eq('id', eventId)
    .single()

  if (eventError) throw eventError
  if (event.created_by !== userId) {
    throw new Error('Only the event creator can delete this event.')
  }

  const { data: reviews, error: reviewsError } = await client
    .from('planning_event_reviews')
    .select('picture_paths')
    .eq('event_id', eventId)

  if (reviewsError) throw reviewsError
  const picturePaths = [
    ...event.picture_paths,
    ...(reviews ?? []).flatMap((review) => review.picture_paths),
  ]
  return picturePaths
}

export async function deletePlanningEvent(
  eventId: string,
  picturePaths: string[],
): Promise<string | null> {
  const client = getClient()
  const { error: prepareError } = await client.rpc('prepare_planning_event_deletion', {
    p_event_id: eventId,
  })
  if (prepareError) throw prepareError

  const { error: deleteError } = await client.rpc('delete_planning_event', {
    p_event_id: eventId,
  })
  if (deleteError) throw deleteError

  try {
    await removePlanningPictures(picturePaths)
  } catch (cleanupError) {
    const message = cleanupError instanceof Error
      ? cleanupError.message
      : 'Unable to remove the event pictures.'
    return `The event was deleted, but its pictures could not be removed: ${message}`
  }

  const { error: cleanupAuthorizationError } = await client.rpc('complete_planning_event_deletion', {
    p_event_id: eventId,
  })
  if (cleanupAuthorizationError) {
    return `The event was deleted, but picture cleanup authorization could not be cleared: ${cleanupAuthorizationError.message}`
  }

  return null
}

export async function respondToPlanningEvent(eventId: string, response: EventResponse) {
  const { data, error } = await getClient().rpc('respond_to_planning_event', {
    p_event_id: eventId,
    p_response: response,
  })
  if (error) throw error
  if (data !== response) throw new Error('The event service did not save your response.')
}

export async function loadPlanningEventReviews(eventId: string): Promise<PlanningEventReview[]> {
  const client = getClient()
  const { data, error } = await client
    .from('planning_event_reviews')
    .select('event_id, reviewer_id, rating, comment, picture_paths, created_at, updated_at')
    .eq('event_id', eventId)
    .order('created_at')

  if (error) throw error
  const rows = data ?? []
  if (rows.length === 0) return []

  const reviewerIds = [...new Set(rows.map((review) => review.reviewer_id))]
  const { data: profiles, error: profilesError } = await client
    .from('profiles')
    .select('id, username')
    .in('id', reviewerIds)
  if (profilesError) throw profilesError

  const namesById = new Map((profiles ?? []).map((profile) => [profile.id, profile.username]))
  const allPicturePaths = rows.flatMap((review) => review.picture_paths)
  const allPictureUrls = await createPlanningPictureUrls(allPicturePaths)
  let imageUrlIndex = 0

  return rows.map((review) => {
    const pictureUrls = allPictureUrls.slice(
      imageUrlIndex,
      imageUrlIndex + review.picture_paths.length,
    )
    imageUrlIndex += review.picture_paths.length
    return {
      ...review,
      reviewer_name: namesById.get(review.reviewer_id) || 'A pal',
      picture_paths: review.picture_paths ?? [],
      picture_urls: pictureUrls,
    } as PlanningEventReview
  })
}

export async function savePlanningEventReview(
  eventId: string,
  userId: string,
  rating: number,
  comment: string,
  pictureFiles: File[],
  preservedPicturePaths: string[],
  removedPicturePaths: string[],
) {
  validatePlanningPictures(pictureFiles, preservedPicturePaths.length)
  const client = getClient()
  const newPicturePaths = await uploadPlanningPictures(
    eventId,
    userId,
    'review',
    pictureFiles,
  )
  const picturePaths = [...preservedPicturePaths, ...newPicturePaths]
  const { error } = await client.rpc('save_planning_event_review', {
    p_event_id: eventId,
    p_rating: rating,
    p_comment: comment.trim(),
    p_picture_paths: picturePaths,
  })
  if (error) {
    try {
      await removePlanningPictures(newPicturePaths)
    } catch (cleanupError) {
      const message = cleanupError instanceof Error ? cleanupError.message : 'Unable to remove uploaded pictures.'
      throw new Error(`${error.message} Picture cleanup also failed: ${message}`)
    }
    throw error
  }

  try {
    await removePlanningPictures(removedPicturePaths)
  } catch (cleanupError) {
    const message = cleanupError instanceof Error ? cleanupError.message : 'Unable to remove old pictures.'
    throw new Error(`Your review was saved, but old pictures could not be removed: ${message}`)
  }
}
