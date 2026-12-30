import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

type NotificationInsert = {
  recipient_id: string
  invitation_id: string | null
  kind: string
  message: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing server configuration for group invitations.')
    return jsonResponse({ error: 'Invitations are not configured on the server.' }, 503)
  }

  const authorization = request.headers.get('Authorization')
  const accessToken = authorization?.replace(/^Bearer\s+/i, '')
  if (!accessToken) {
    return jsonResponse({ error: 'Sign in before sending invitations.' }, 401)
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: { user }, error: authError } = await admin.auth.getUser(accessToken)
  if (authError || !user?.email) {
    return jsonResponse({ error: 'Your session is invalid. Please sign in again.' }, 401)
  }

  let body: Record<string, unknown>
  try {
    const parsedBody: unknown = await request.json()
    if (!isRecord(parsedBody)) {
      return jsonResponse({ error: 'Invalid request body.' }, 400)
    }
    body = parsedBody
  } catch {
    return jsonResponse({ error: 'Invalid request body.' }, 400)
  }

  const palType = body.palType
  const groupName = typeof body.groupName === 'string' ? body.groupName.trim() : ''
  const submittedEmails = Array.isArray(body.emails) ? body.emails : []
  const emails = [...new Set(
    submittedEmails
      .filter((email): email is string => typeof email === 'string')
      .map((email) => email.trim().toLowerCase()),
  )]

  if (palType !== 'couple' && palType !== 'group') {
    return jsonResponse({ error: 'Choose whether these pals are a couple or a group.' }, 400)
  }

  if (palType === 'group' && (!groupName || groupName.length > 60)) {
    return jsonResponse({ error: 'Group names must be between 1 and 60 characters.' }, 400)
  }

  if (emails.length === 0 || emails.length > 10) {
    return jsonResponse({ error: 'Enter between 1 and 10 email addresses.' }, 400)
  }

  if (palType === 'couple' && emails.length !== 1) {
    return jsonResponse({ error: 'A couple invitation must have exactly one recipient.' }, 400)
  }

  if (emails.some((email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return jsonResponse({ error: 'One or more email addresses are invalid.' }, 400)
  }

  if (emails.includes(user.email.toLowerCase())) {
    return jsonResponse({ error: 'You cannot invite your own email address.' }, 400)
  }

  const { data: senderProfile, error: senderProfileError } = await admin
    .from('profiles')
    .select('username')
    .eq('id', user.id)
    .maybeSingle()

  if (senderProfileError) {
    console.error('Unable to load the sender profile:', senderProfileError.message)
    return jsonResponse({ error: 'Unable to load your profile.' }, 500)
  }

  const senderName = senderProfile?.username || user.email.split('@')[0]
  const { data: recipientProfiles, error: recipientProfilesError } = await admin
    .from('profiles')
    .select('id, email, username')
    .in('email', emails)

  if (recipientProfilesError) {
    console.error('Unable to look up invitation recipients:', recipientProfilesError.message)
    return jsonResponse({ error: 'Unable to prepare invitations.' }, 500)
  }

  const profilesByEmail = new Map(
    (recipientProfiles ?? []).map((profile) => [profile.email.toLowerCase(), profile]),
  )

  if (emails.some((email) => !profilesByEmail.has(email))) {
    return jsonResponse({
      error: 'Every invited email must belong to an existing Yventually account. Ask them to sign up, then try again.',
    }, 400)
  }

  const { data: group, error: groupError } = await admin
    .from('groups')
    .insert({
      name: palType === 'group' ? groupName : null,
      kind: palType,
      created_by: user.id,
    })
    .select('id, name, kind')
    .single()

  if (groupError || !group) {
    console.error('Unable to create the planning group:', groupError?.message)
    return jsonResponse({ error: 'Unable to create your pals.' }, 500)
  }

  const cleanupGroup = async () => {
    const { error } = await admin.from('groups').delete().eq('id', group.id)
    if (error) console.error('Unable to remove an incomplete group:', error.message)
  }

  const { error: ownerError } = await admin.from('group_members').insert({
    group_id: group.id,
    user_id: user.id,
    role: 'owner',
  })

  if (ownerError) {
    console.error('Unable to add the group owner:', ownerError.message)
    await cleanupGroup()
    return jsonResponse({ error: 'Unable to create your pals.' }, 500)
  }

  const inviteRows = await Promise.all(emails.map(async (email) => {
    const token = `${crypto.randomUUID()}${crypto.randomUUID()}`
    return {
      email,
      token,
      row: {
        group_id: group.id,
        inviter_id: user.id,
        invitee_email: email,
        invitee_user_id: profilesByEmail.get(email)?.id ?? null,
        token_hash: await sha256(token),
      },
    }
  }))

  const { data: invitations, error: invitationError } = await admin
    .from('group_invitations')
    .insert(inviteRows.map(({ row }) => row))
    .select('id, invitee_email, invitee_user_id')

  if (invitationError || !invitations) {
    console.error('Unable to create group invitations:', invitationError?.message)
    await cleanupGroup()
    return jsonResponse({ error: 'Unable to create invitations.' }, 500)
  }

  const invitationsByEmail = new Map(invitations.map((invitation) => [invitation.invitee_email, invitation]))
  const notifications: NotificationInsert[] = emails.flatMap((email) => {
    const invitation = invitationsByEmail.get(email)
    if (!invitation?.invitee_user_id) return []
    return [{
      recipient_id: invitation.invitee_user_id,
      invitation_id: invitation.id,
      kind: 'group_invite',
      message: palType === 'couple'
        ? `${senderName} invited you to plan together as a couple.`
        : `${senderName} invited you to plan with "${groupName}".`,
    }]
  })

  if (notifications.length !== invitations.length) {
    console.error('An invitation was created without a registered recipient.')
    await cleanupGroup()
    return jsonResponse({ error: 'Unable to prepare every invitation notification.' }, 500)
  }

  notifications.push({
    recipient_id: user.id,
    invitation_id: null,
    kind: 'group_invite_sent',
    message: palType === 'couple'
      ? `Couple invitation sent to ${profilesByEmail.get(emails[0])?.username || emails[0].split('@')[0]}.`
      : `In-app invitations created for "${groupName}".`,
  })

  const { error: notificationError } = await admin.from('notifications').insert(notifications)
  if (notificationError) {
    console.error('Unable to create invitation notifications:', notificationError.message)
    await cleanupGroup()
    return jsonResponse({ error: 'Unable to create invitation notifications.' }, 500)
  }

  return jsonResponse({ groupId: group.id, invitedCount: invitations.length }, 201)
})
