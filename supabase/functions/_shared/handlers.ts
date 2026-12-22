// The four steps of connecting Garmin. Each server function's index.ts only passes the request in.
//   connect    (logged in)  → a Garmin login URL, with a one-time state and PKCE
//   callback   (Garmin)     → back to the app, carrying code and state; touches nothing
//   finish     (logged in)  → the app hands code and state back: tokens are fetched and stored
//   disconnect (logged in)  → Garmin is told to stop, then the link is removed
// Finishing in the app, with the runner's login, means a Garmin login can only ever end up in
// the account of the browser that started it.
import {
  GARMIN,
  CODE,
  STATE,
  authorizeUrl,
  parsePermissions,
  parseTokens,
  parseUserId,
} from './garmin.ts'
import { challengeFor, newState, newVerifier } from './pkce.ts'
import { readJson } from './requests.ts'
import {
  appUrl,
  json,
  now,
  preflight,
  redirectUri,
  rpc,
  setting,
  userId,
  type Deps,
} from './server.ts'
import { seal, tokenKey, unseal } from './tokens.ts'

const notPost = (deps: Deps, request: Request) =>
  request.method === 'POST' ? null : json(deps, request, 405, { error: 'method' })

/** Logs where it broke, never a token, code or body. */
async function guarded(deps: Deps, request: Request, step: string, run: () => Promise<Response>) {
  try {
    return await run()
  } catch (e) {
    console.error(`${step}: ${e instanceof Error ? e.message : 'failed'}`)
    return json(deps, request, 502, { error: 'failed' })
  }
}

export function handleConnect(request: Request, deps: Deps): Promise<Response> {
  return guarded(deps, request, 'connect', async () => {
    const early = preflight(deps, request) ?? notPost(deps, request)
    if (early) return early
    const me = await userId(deps, request)
    if (!me) return json(deps, request, 401, { error: 'login' })
    const state = newState()
    const verifier = newVerifier()
    const started = await rpc(deps, 'garmin_begin', {
      p_account: me,
      p_state: state,
      p_verifier: verifier,
    })
    if (started === 'not-allowed') return json(deps, request, 403, { error: 'not-allowed' })
    if (started !== 'ok') return json(deps, request, 429, { error: 'too-many' })
    const url = authorizeUrl(
      setting(deps, 'GARMIN_CLIENT_ID'),
      await challengeFor(verifier),
      state,
      redirectUri(deps),
    )
    return json(deps, request, 200, { url })
  })
}

/** Garmin's redirect lands here. Always back to the fixed app address, never one from the request. */
export function handleCallback(request: Request, deps: Deps): Response {
  const params = new URL(request.url).searchParams
  const code = params.get('code') ?? ''
  const state = params.get('state') ?? ''
  const result =
    request.method !== 'GET'
      ? 'garmin=failed'
      : CODE.test(code) && STATE.test(state)
        ? new URLSearchParams({ garmin: 'finish', code, state }).toString()
        : params.has('error') || !params.has('code')
          ? 'garmin=denied'
          : 'garmin=failed'
  // In the part after #, which the browser never sends to any server.
  return new Response(null, {
    status: 303,
    headers: {
      location: `${appUrl(deps)}#/settings?${result}`,
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
    },
  })
}

async function tokenRequest(deps: Deps, form: Record<string, string>) {
  return deps.fetch(GARMIN.token, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: setting(deps, 'GARMIN_CLIENT_ID'),
      client_secret: setting(deps, 'GARMIN_CLIENT_SECRET'),
      ...form,
    }),
  })
}

async function garminGet(deps: Deps, path: string, access: string) {
  const answer = await deps.fetch(`${GARMIN.api}${path}`, {
    headers: { authorization: `Bearer ${access}` },
  })
  if (!answer.ok) throw new Error(`Garmin ${path} answered ${answer.status}`)
  return answer.json()
}

export function handleFinish(request: Request, deps: Deps): Promise<Response> {
  return guarded(deps, request, 'finish', async () => {
    const early = preflight(deps, request) ?? notPost(deps, request)
    if (early) return early
    const me = await userId(deps, request)
    if (!me) return json(deps, request, 401, { error: 'login' })
    const body = await readJson(request, 2048)
    if (!body.ok) return json(deps, request, body.status, { error: 'body' })
    const { code, state } = (body.value ?? {}) as { code?: unknown; state?: unknown }
    if (
      typeof code !== 'string' ||
      !CODE.test(code) ||
      typeof state !== 'string' ||
      !STATE.test(state)
    ) {
      return json(deps, request, 400, { error: 'body' })
    }
    const verifier = await rpc(deps, 'garmin_take_state', { p_account: me, p_state: state })
    if (typeof verifier !== 'string') return json(deps, request, 410, { error: 'expired' })

    const answer = await tokenRequest(deps, {
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
      redirect_uri: redirectUri(deps),
    })
    const tokens = answer.ok ? parseTokens(await answer.json(), now(deps)) : null
    if (!tokens) throw new Error(`token exchange answered ${answer.status}`)
    const garminUser = parseUserId(await garminGet(deps, '/user/id', tokens.access))
    const permissions = parsePermissions(await garminGet(deps, '/user/permissions', tokens.access))
    if (!garminUser || !permissions) throw new Error('Garmin user or permissions unreadable')

    const key = await tokenKey(deps.env.get('GARMIN_TOKEN_KEY'))
    const saved = await rpc(deps, 'garmin_save_link', {
      p_account: me,
      p_user_id: garminUser,
      p_access: await seal(tokens.access, me, key),
      p_refresh: await seal(tokens.refresh, me, key),
      p_access_expires: tokens.accessExpires.toISOString(),
      p_refresh_expires: tokens.refreshExpires.toISOString(),
      p_permissions: permissions,
    })
    if (saved === 'taken') return json(deps, request, 409, { error: 'taken' })
    return json(deps, request, 200, {
      status: 'connected',
      activityExport: permissions.includes('ACTIVITY_EXPORT'),
    })
  })
}

/** A usable access token for disconnecting, renewed if it has run out. null: Garmin no longer knows us. */
async function accessFor(
  deps: Deps,
  me: string,
  link: Record<string, unknown>,
): Promise<string | null> {
  const key = await tokenKey(deps.env.get('GARMIN_TOKEN_KEY'))
  const expires = new Date(String(link.access_expires_at))
  if (expires > now(deps)) return unseal(String(link.access_token), me, key)
  const refresh = await unseal(String(link.refresh_token), me, key)
  if (!refresh) return null
  const answer = await tokenRequest(deps, { grant_type: 'refresh_token', refresh_token: refresh })
  if (answer.status === 400 || answer.status === 401) return null // refresh token no longer valid
  const tokens = answer.ok ? parseTokens(await answer.json(), now(deps)) : null
  if (!tokens) throw new Error(`token refresh answered ${answer.status}`)
  return tokens.access
}

export function handleDisconnect(request: Request, deps: Deps): Promise<Response> {
  return guarded(deps, request, 'disconnect', async () => {
    const early = preflight(deps, request) ?? notPost(deps, request)
    if (early) return early
    const me = await userId(deps, request)
    if (!me) return json(deps, request, 401, { error: 'login' })
    const rows = await rpc(deps, 'garmin_link_of', { p_account: me })
    const link = Array.isArray(rows) ? (rows[0] as Record<string, unknown> | undefined) : undefined
    if (link) {
      const access = await accessFor(deps, me, link)
      if (access) {
        const answer = await deps.fetch(`${GARMIN.api}/user/registration`, {
          method: 'DELETE',
          headers: { authorization: `Bearer ${access}` },
        })
        // 401/403/404: Garmin already let go of us. Anything else: keep the link and try again.
        if (!answer.ok && ![401, 403, 404].includes(answer.status)) {
          throw new Error(`Garmin deregistration answered ${answer.status}`)
        }
      } else {
        console.error('disconnect: tokens unusable, removing the link without telling Garmin')
      }
    }
    await rpc(deps, 'garmin_forget', { p_account: me })
    return json(deps, request, 200, { status: 'disconnected' })
  })
}
