import { beforeEach, describe, expect, it } from 'vitest'
import { handleCallback, handleConnect, handleDisconnect, handleFinish } from './handlers.ts'
import type { Deps } from './server.ts'
import { tokenKey, unseal } from './tokens.ts'

// Everything here is made up: no real Garmin or Supabase values.
const ME = '00000000-0000-4000-8000-0000000000a1'
const KEY = btoa(String.fromCharCode(...Array.from({ length: 32 }, (_, i) => i)))
const ENV: Record<string, string> = {
  SUPABASE_URL: 'http://db.test',
  SUPABASE_ANON_KEY: 'anon-test',
  SUPABASE_SERVICE_ROLE_KEY: 'service-test',
  GARMIN_CLIENT_ID: 'client-test',
  GARMIN_CLIENT_SECRET: 'secret-test',
  GARMIN_TOKEN_KEY: KEY,
  GARMIN_APP_URL: 'http://app.test/shortpace/',
}
const STATE = 'S'.repeat(43)
const NOW = new Date('2026-12-18T12:00:00Z')

interface Call {
  url: string
  method: string
  body: string
  headers: Headers
}
let calls: Call[]
let answers: Record<string, () => Response>

const reply = (status: number, body?: unknown) => () =>
  new Response(body === undefined ? null : JSON.stringify(body), { status })

function deps(): Deps {
  return {
    env: { get: (name) => ENV[name] },
    now: () => NOW,
    fetch: (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      calls.push({
        url,
        method,
        body: String(init?.body ?? ''),
        headers: new Headers(init?.headers),
      })
      const route = Object.keys(answers).find((k) => `${method} ${url}`.startsWith(k))
      const answer = route ? answers[route] : undefined
      return answer ? answer() : new Response(null, { status: 599 })
    }) as typeof fetch,
  }
}

const post = (path: string, body?: unknown, login = true) =>
  new Request(`http://fn.test/${path}`, {
    method: 'POST',
    headers: login ? { authorization: 'Bearer user-jwt', origin: 'http://app.test' } : {},
    body: body === undefined ? null : JSON.stringify(body),
  })
const sent = (name: string) => calls.find((c) => c.url.endsWith(`/rpc/${name}`))
const args = (name: string) => JSON.parse(sent(name)?.body ?? '{}') as Record<string, unknown>

beforeEach(() => {
  calls = []
  answers = { 'GET http://db.test/auth/v1/user': reply(200, { id: ME }) }
})

describe('connect', () => {
  it('needs a login', async () => {
    answers['GET http://db.test/auth/v1/user'] = reply(401)
    expect((await handleConnect(post('c'), deps())).status).toBe(401)
    expect(sent('garmin_begin')).toBeUndefined()
  })

  it('refuses accounts that are not on the list', async () => {
    answers['POST http://db.test/rest/v1/rpc/garmin_begin'] = reply(200, 'not-allowed')
    expect((await handleConnect(post('c'), deps())).status).toBe(403)
  })

  it('stores a state and verifier and sends the runner to Garmin with the challenge', async () => {
    answers['POST http://db.test/rest/v1/rpc/garmin_begin'] = reply(200, 'ok')
    const answer = await handleConnect(post('c'), deps())
    expect(answer.headers.get('access-control-allow-origin')).toBe('http://app.test')
    const url = new URL(((await answer.json()) as { url: string }).url)
    const stored = args('garmin_begin')
    expect(stored.p_account).toBe(ME)
    expect(url.origin + url.pathname).toBe('https://connect.garmin.com/oauth2Confirm')
    expect(url.searchParams.get('state')).toBe(stored.p_state)
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    expect(url.searchParams.get('code_challenge')).not.toBe(stored.p_verifier)
    expect(url.toString()).not.toContain('secret-test')
  })
})

describe('callback', () => {
  const back = (query: string) =>
    handleCallback(new Request(`http://fn.test/garmin-callback?${query}`), deps()).headers.get(
      'location',
    )

  it('carries code and state back to the app, after the #', () => {
    expect(back(`code=abc123&state=${STATE}`)).toBe(
      `http://app.test/shortpace/#/settings?garmin=finish&code=abc123&state=${STATE}`,
    )
  })

  it('never follows a return address from the request', () => {
    expect(back(`code=abc&state=${STATE}&redirect_uri=https://evil.test`)).toMatch(
      /^http:\/\/app\.test\//,
    )
  })

  it('says denied when the runner said no, failed when the values are odd', () => {
    expect(back('error=access_denied')).toMatch(/garmin=denied$/)
    expect(back(`code=<script>&state=${STATE}`)).toMatch(/garmin=failed$/)
    expect(back('code=abc&state=short')).toMatch(/garmin=failed$/)
  })
})

describe('finish', () => {
  beforeEach(() => {
    answers['POST http://db.test/rest/v1/rpc/garmin_take_state'] = reply(200, 'v'.repeat(43))
    answers['POST https://diauth.garmin.com/'] = reply(200, {
      access_token: 'made-up-access-token-0001',
      refresh_token: 'made-up-refresh-token-0001',
      expires_in: 86400,
      refresh_token_expires_in: 7775998,
    })
    answers['GET https://apis.garmin.com/partner-gateway/rest/user/id'] = reply(200, {
      userId: 'garmin-user-1',
    })
    answers['GET https://apis.garmin.com/partner-gateway/rest/user/permissions'] = reply(200, {
      permissions: ['ACTIVITY_EXPORT'],
    })
    answers['POST http://db.test/rest/v1/rpc/garmin_save_link'] = reply(200, 'saved')
  })

  it('swaps the code on the server and stores only sealed tokens', async () => {
    const answer = await handleFinish(post('f', { code: 'abc', state: STATE }), deps())
    expect(await answer.json()).toEqual({ status: 'connected', activityExport: true })
    const swap = calls.find((c) => c.url.startsWith('https://diauth.garmin.com/'))
    const form = new URLSearchParams(swap?.body)
    expect(form.get('code_verifier')).toBe('v'.repeat(43))
    expect(form.get('client_secret')).toBe('secret-test')
    const saved = args('garmin_save_link')
    expect(saved.p_user_id).toBe('garmin-user-1')
    expect(JSON.stringify(saved)).not.toContain('made-up-access-token')
    const key = await tokenKey(KEY)
    expect(await unseal(String(saved.p_access), ME, key)).toBe('made-up-access-token-0001')
    // Renewed 10 minutes before Garmin's day is up.
    expect(saved.p_access_expires).toBe('2026-12-19T11:50:00.000Z')
  })

  it('refuses a used, expired or foreign state before asking Garmin anything', async () => {
    answers['POST http://db.test/rest/v1/rpc/garmin_take_state'] = reply(200, null)
    expect((await handleFinish(post('f', { code: 'abc', state: STATE }), deps())).status).toBe(410)
    expect(calls.some((c) => c.url.includes('garmin.com'))).toBe(false)
  })

  it('refuses bad input and a missing login', async () => {
    expect((await handleFinish(post('f', { code: 'abc', state: 'x' }), deps())).status).toBe(400)
    expect((await handleFinish(post('f', 'x'.repeat(3000)), deps())).status).toBe(413)
    answers['GET http://db.test/auth/v1/user'] = reply(401)
    expect((await handleFinish(post('f', { code: 'abc', state: STATE }), deps())).status).toBe(401)
  })

  it('says so when the Garmin account already feeds another account', async () => {
    answers['POST http://db.test/rest/v1/rpc/garmin_save_link'] = reply(200, 'taken')
    expect((await handleFinish(post('f', { code: 'abc', state: STATE }), deps())).status).toBe(409)
  })

  it('stores nothing when Garmin refuses the code', async () => {
    answers['POST https://diauth.garmin.com/'] = reply(400, { error: 'invalid_grant' })
    expect((await handleFinish(post('f', { code: 'abc', state: STATE }), deps())).status).toBe(502)
    expect(sent('garmin_save_link')).toBeUndefined()
  })
})

describe('disconnect', () => {
  async function link(expires: string) {
    const { seal } = await import('./tokens.ts')
    const key = await tokenKey(KEY)
    answers['POST http://db.test/rest/v1/rpc/garmin_link_of'] = reply(200, [
      {
        access_token: await seal('made-up-access-token-0001', ME, key),
        refresh_token: await seal('made-up-refresh-token-0001', ME, key),
        access_expires_at: expires,
      },
    ])
    answers['POST http://db.test/rest/v1/rpc/garmin_forget'] = reply(204)
  }
  const deleted = () => calls.find((c) => c.method === 'DELETE')

  it('tells Garmin, then removes the link', async () => {
    await link('2026-12-19T00:00:00Z')
    answers['DELETE https://apis.garmin.com/partner-gateway/rest/user/registration'] = reply(204)
    expect((await handleDisconnect(post('d'), deps())).status).toBe(200)
    expect(deleted()?.headers.get('authorization')).toBe('Bearer made-up-access-token-0001')
    expect(args('garmin_forget').p_account).toBe(ME)
  })

  it('renews an expired access token first', async () => {
    await link('2026-12-17T00:00:00Z')
    answers['POST https://diauth.garmin.com/'] = reply(200, {
      access_token: 'made-up-access-token-0002',
      refresh_token: 'made-up-refresh-token-0002',
      expires_in: 86400,
      refresh_token_expires_in: 7775998,
    })
    answers['DELETE https://apis.garmin.com/partner-gateway/rest/user/registration'] = reply(204)
    await handleDisconnect(post('d'), deps())
    expect(deleted()?.headers.get('authorization')).toBe('Bearer made-up-access-token-0002')
  })

  it('keeps the link when Garmin is down, so the runner can try again', async () => {
    await link('2026-12-19T00:00:00Z')
    answers['DELETE https://apis.garmin.com/partner-gateway/rest/user/registration'] = reply(503)
    expect((await handleDisconnect(post('d'), deps())).status).toBe(502)
    expect(sent('garmin_forget')).toBeUndefined()
  })
})
