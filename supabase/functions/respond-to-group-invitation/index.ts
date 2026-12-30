import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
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
    console.error('Missing server configuration for invitation responses.')
    return jsonResponse({ error: 'Invitation responses are not configured on the server.' }, 503)
  }

  const authorization = request.headers.get('Authorization')
  const accessToken = authorization?.replace(/^Bearer\s+/i, '')
  if (!accessToken) {
    return jsonResponse({ error: 'Sign in to respond to this invitation.' }, 401)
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

  const decision = body.decision
  if (decision !== 'accepted' && decision !== 'declined') {
    return jsonResponse({ error: 'Choose whether to accept or decline the invitation.' }, 400)
  }

  let invitationId: string | null = null
  if (typeof body.invitationId === 'string') {
    invitationId = body.invitationId
  } else if (typeof body.token === 'string' && body.token.length >= 32) {
    const tokenHash = await sha256(body.token)
    const { data: invitation, error: invitationError } = await admin
      .from('group_invitations')
      .select('id')
      .eq('token_hash', tokenHash)
      .maybeSingle()

    if (invitationError) {
      console.error('Unable to look up the invitation:', invitationError.message)
      return jsonResponse({ error: 'Unable to load this invitation.' }, 500)
    }

    invitationId = invitation?.id ?? null
  }

  if (!invitationId) {
    return jsonResponse({ error: 'This invitation link is invalid or has expired.' }, 404)
  }

  const { data, error: responseError } = await admin.rpc('respond_to_group_invitation', {
    p_invitation_id: invitationId,
    p_user_id: user.id,
    p_decision: decision,
  })

  if (responseError) {
    const message = responseError.message
    const status = message.includes('different email') ? 403
      : message.includes('no longer pending') ? 409
        : 400
    return jsonResponse({ error: message }, status)
  }

  return jsonResponse({ groupId: data.group_id, status: data.status })
})
