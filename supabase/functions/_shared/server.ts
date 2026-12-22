// What every server function needs: settings, answers, the logged-in user and database calls.

export interface Env {
  get(name: string): string | undefined
}
export interface Deps {
  fetch: typeof fetch
  env: Env
  now?: () => Date
}

export const now = (deps: Deps) => deps.now?.() ?? new Date()

/** A setting that must exist. Throws without saying more than its name. */
export function setting(deps: Deps, name: string): string {
  const value = deps.env.get(name)
  if (!value) throw new Error(`${name} is not set`)
  return value
}

/** The app's address (the page Garmin sends the runner back to). */
export const appUrl = (deps: Deps) =>
  deps.env.get('GARMIN_APP_URL') ?? 'http://localhost:5173/shortpace/'

export const redirectUri = (deps: Deps) =>
  deps.env.get('GARMIN_REDIRECT_URI') ?? 'http://127.0.0.1:54321/functions/v1/garmin-callback'

/** Only the app itself may call the functions from a browser. */
function cors(deps: Deps, request: Request): Record<string, string> {
  const origin = new URL(appUrl(deps)).origin
  return request.headers.get('origin') === origin
    ? {
        'access-control-allow-origin': origin,
        'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
        'access-control-allow-methods': 'POST, OPTIONS',
        vary: 'origin',
      }
    : { vary: 'origin' }
}

export function json(deps: Deps, request: Request, status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
      ...cors(deps, request),
    },
  })
}

/** The answer to a browser's "may I?" before the real call, or null for any other request. */
export function preflight(deps: Deps, request: Request): Response | null {
  return request.method === 'OPTIONS'
    ? new Response(null, { status: 204, headers: cors(deps, request) })
    : null
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** The logged-in account, asked of Supabase Auth itself, so a forged token gets nowhere. */
export async function userId(deps: Deps, request: Request): Promise<string | null> {
  const auth = request.headers.get('authorization')
  if (!auth?.startsWith('Bearer ') || auth.length > 4096) return null
  const answer = await deps.fetch(`${setting(deps, 'SUPABASE_URL')}/auth/v1/user`, {
    headers: { apikey: setting(deps, 'SUPABASE_ANON_KEY'), authorization: auth },
  })
  if (!answer.ok) return null
  const id = ((await answer.json()) as { id?: unknown }).id
  return typeof id === 'string' && UUID.test(id) ? id : null
}

/** Calls one of the database's Garmin functions, which only the service role may call. */
export async function rpc(
  deps: Deps,
  name: string,
  args: Record<string, unknown>,
): Promise<unknown> {
  const key = setting(deps, 'SUPABASE_SERVICE_ROLE_KEY')
  const answer = await deps.fetch(`${setting(deps, 'SUPABASE_URL')}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: key, authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  })
  if (!answer.ok) throw new Error(`database call ${name} failed (${answer.status})`)
  return answer.status === 204 ? null : answer.json()
}
