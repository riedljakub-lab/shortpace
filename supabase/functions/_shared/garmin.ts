// Garmin Connect: addresses, the login URL, and strict reading of Garmin's answers.

export const GARMIN = {
  authorize: 'https://connect.garmin.com/oauth2Confirm',
  token: 'https://diauth.garmin.com/di-oauth2-service/oauth/token',
  api: 'https://apis.garmin.com/partner-gateway/rest',
} as const

/** What Garmin sends back to the callback. */
export const CODE = /^[A-Za-z0-9._~-]{1,512}$/
export const STATE = /^[A-Za-z0-9_-]{43}$/

/** Renew this long before Garmin's stated expiry, so a slow network never meets a dead token. */
const MARGIN_S = 600

export function authorizeUrl(
  clientId: string,
  challenge: string,
  state: string,
  redirectUri: string,
) {
  const url = new URL(GARMIN.authorize)
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    redirect_uri: redirectUri,
    state,
  }).toString()
  return url.toString()
}

export interface Tokens {
  access: string
  refresh: string
  accessExpires: Date
  refreshExpires: Date
}

const TOKEN = /^[\x21-\x7e]{20,4000}$/
const seconds = (v: unknown) =>
  typeof v === 'number' && Number.isInteger(v) && v > MARGIN_S && v <= 400 * 86400 ? v : null

/** null unless every field is there, of the right type and a sane size. */
export function parseTokens(body: unknown, now: Date): Tokens | null {
  if (typeof body !== 'object' || body === null) return null
  const b = body as Record<string, unknown>
  const access = b.access_token
  const refresh = b.refresh_token
  const accessIn = seconds(b.expires_in)
  const refreshIn = seconds(b.refresh_token_expires_in)
  if (typeof access !== 'string' || !TOKEN.test(access)) return null
  if (typeof refresh !== 'string' || !TOKEN.test(refresh)) return null
  if (accessIn === null || refreshIn === null) return null
  const at = (s: number) => new Date(now.getTime() + (s - MARGIN_S) * 1000)
  return { access, refresh, accessExpires: at(accessIn), refreshExpires: at(refreshIn) }
}

export function parseUserId(body: unknown): string | null {
  const id = (body as { userId?: unknown } | null)?.userId
  return typeof id === 'string' && /^[A-Za-z0-9-]{1,100}$/.test(id) ? id : null
}

export function parsePermissions(body: unknown): string[] | null {
  const list = (body as { permissions?: unknown } | null)?.permissions
  if (!Array.isArray(list) || list.length > 20) return null
  return list.every((p) => typeof p === 'string' && /^[A-Z_]{1,40}$/.test(p)) ? list : null
}
