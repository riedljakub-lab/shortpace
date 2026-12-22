import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { createGarminDesk } from './garminDesk'

function client(invoke: (name: string) => { data: unknown; error: unknown }) {
  return {
    rpc: () => Promise.resolve({ data: [], error: null }),
    functions: { invoke: (name: string) => Promise.resolve(invoke(name)) },
  } as unknown as SupabaseClient
}
const failed = (status: number) => ({
  data: null,
  error: { context: new Response(null, { status }) },
})

describe('Garmin desk', () => {
  it('follows only an address on Garmin Connect', async () => {
    const good = 'https://connect.garmin.com/oauth2Confirm?state=x'
    expect(
      await createGarminDesk(client(() => ({ data: { url: good }, error: null }))).start(),
    ).toEqual({
      url: good,
    })
    for (const url of ['https://evil.test/oauth2Confirm', 'javascript:alert(1)', 'not a url', 42]) {
      expect(await createGarminDesk(client(() => ({ data: { url }, error: null }))).start()).toBe(
        'failed',
      )
    }
  })

  it('turns server answers into plain outcomes', async () => {
    expect(await createGarminDesk(client(() => failed(403))).start()).toBe('not-allowed')
    expect(await createGarminDesk(client(() => failed(429))).start()).toBe('too-many')
    expect(await createGarminDesk(client(() => failed(409))).finish('c', 's')).toBe('taken')
    expect(await createGarminDesk(client(() => failed(410))).finish('c', 's')).toBe('expired')
    expect(await createGarminDesk(client(() => failed(502))).finish('c', 's')).toBe('failed')
    expect(
      await createGarminDesk(client(() => ({ data: null, error: null }))).finish('c', 's'),
    ).toBe('connected')
    expect(await createGarminDesk(client(() => failed(502))).disconnect()).toBe(false)
  })

  it('reads no link as null', async () => {
    expect(await createGarminDesk(client(() => ({ data: null, error: null }))).link()).toBeNull()
  })
})
