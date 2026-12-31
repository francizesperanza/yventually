import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

type NotificationInsert = {
  recipient_id: string
  invitation_id: null
  message_id: string
  kind: 'pal_message'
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

function getName(username: string | null | undefined, email: string | null | undefined) {
  return username?.trim() || email?.split('@')[0] || 'A pal'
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
    console.error('Missing server configuration for pal messages.')
    return jsonResponse({ error: 'Mail is not configured on the server.' }, 503)
  }

  const authorization = request.headers.get('Authorization')
  const accessToken = authorization?.replace(/^Bearer\s+/i, '')
  if (!accessToken) {
    return jsonResponse({ error: 'Sign in before sending mail.' }, 401)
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

  const groupId = typeof body.groupId === 'string' ? body.groupId : ''
  const messageBody = typeof body.body === 'string' ? body.body.trim() : ''
  const messageLength = [...messageBody].length

  if (!groupId) {
    return jsonResponse({ error: 'Choose which pals to send mail to.' }, 400)
  }
  if (messageLength === 0) {
    return jsonResponse({ error: 'Write a message before sending.' }, 400)
  }
  if (messageLength > 500) {
    return jsonResponse({ error: 'Messages can be up to 500 characters.' }, 400)
  }

  const { data: pal, error: palError } = await admin
    .from('groups')
    .select('id, kind, name')
    .eq('id', groupId)
    .maybeSingle()

  if (palError) {
    console.error('Unable to load the selected pals:', palError.message)
    return jsonResponse({ error: 'Unable to load these pals.' }, 500)
  }
  if (!pal) {
    return jsonResponse({ error: 'These pals could not be found.' }, 404)
  }

  const { data: members, error: membersError } = await admin
    .from('group_members')
    .select('user_id')
    .eq('group_id', groupId)

  if (membersError) {
    console.error('Unable to load pal members:', membersError.message)
    return jsonResponse({ error: 'Unable to find the message recipients.' }, 500)
  }

  const memberIds = [...new Set((members ?? []).map((member) => member.user_id))]
  if (!memberIds.includes(user.id)) {
    return jsonResponse({ error: 'You are not a member of these pals.' }, 403)
  }

  const recipientIds = memberIds.filter((memberId) => memberId !== user.id)
  if (recipientIds.length === 0) {
    return jsonResponse({ error: 'No other pals have joined yet.' }, 409)
  }
  if (pal.kind === 'couple' && recipientIds.length !== 1) {
    return jsonResponse({ error: 'A Couple must have exactly one other member.' }, 409)
  }

  const { data: profiles, error: profilesError } = await admin
    .from('profiles')
    .select('id, username, email')
    .in('id', memberIds)

  if (profilesError) {
    console.error('Unable to load pal profiles:', profilesError.message)
    return jsonResponse({ error: 'Unable to prepare your message.' }, 500)
  }

  const profilesById = new Map((profiles ?? []).map((profile) => [profile.id, profile]))
  const senderProfile = profilesById.get(user.id)
  const senderName = getName(senderProfile?.username, senderProfile?.email ?? user.email)
  let recipientLabel: string

  if (pal.kind === 'couple') {
    const partnerId = recipientIds[0]
    if (!partnerId) {
      return jsonResponse({ error: 'No other pal has joined yet.' }, 409)
    }
    const partner = profilesById.get(partnerId)
    const { data: nickname, error: nicknameError } = await admin
      .from('couple_nicknames')
      .select('nickname')
      .eq('group_id', groupId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (nicknameError) {
      console.error('Unable to load the partner nickname:', nicknameError.message)
      return jsonResponse({ error: 'Unable to prepare your message.' }, 500)
    }

    recipientLabel = nickname?.nickname || getName(partner?.username, partner?.email)
  } else {
    recipientLabel = `All pals in "${pal.name ?? 'this group'}"`
  }

  const { data: message, error: messageError } = await admin
    .from('pal_messages')
    .insert({
      group_id: groupId,
      sender_id: user.id,
      sender_name: senderName,
      recipient_label: recipientLabel,
      body: messageBody,
    })
    .select('id')
    .single()

  if (messageError || !message) {
    console.error('Unable to save pal message:', messageError?.message)
    return jsonResponse({ error: 'Unable to save your message.' }, 500)
  }

  const notifications: NotificationInsert[] = recipientIds.map((recipientId) => ({
    recipient_id: recipientId,
    invitation_id: null,
    message_id: message.id,
    kind: 'pal_message',
    message: `${senderName} sent: "${messageBody}"`,
  }))
  const { error: notificationError } = await admin.from('notifications').insert(notifications)

  if (notificationError) {
    console.error('Unable to create pal message notifications:', notificationError.message)
    const { error: cleanupError } = await admin.from('pal_messages').delete().eq('id', message.id)
    if (cleanupError) console.error('Unable to remove an unnotified message:', cleanupError.message)
    return jsonResponse({ error: 'Unable to notify the recipients of your message.' }, 500)
  }

  return jsonResponse({ messageId: message.id }, 201)
})
