import { describe, expect, it } from 'vitest'
import { readJson, sameSecret } from './requests.ts'

const post = (body?: string) =>
  new Request('https://example.test/', { method: 'POST', body: body ?? null })

describe('sameSecret', () => {
  it('accepts only the exact secret', async () => {
    expect(await sameSecret('made-up-value', 'made-up-value')).toBe(true)
    expect(await sameSecret('made-up-valuf', 'made-up-value')).toBe(false)
    expect(await sameSecret('made-up', 'made-up-value')).toBe(false)
  })

  it('lets nobody in when either side is missing', async () => {
    expect(await sameSecret(null, 'made-up-value')).toBe(false)
    expect(await sameSecret('', '')).toBe(false)
    expect(await sameSecret('made-up-value', undefined)).toBe(false)
  })
})

describe('readJson', () => {
  it('reads JSON up to the limit, also with letters of several bytes', async () => {
    expect(await readJson(post('{"a":"č"}'), 10)).toEqual({ ok: true, value: { a: 'č' } })
  })

  it('refuses a bigger body', async () => {
    expect(await readJson(post('{"a":"č"}'), 9)).toEqual({ ok: false, status: 413 })
  })

  it('refuses what is not JSON, or nothing at all', async () => {
    expect(await readJson(post('{'), 10)).toEqual({ ok: false, status: 400 })
    expect(await readJson(post(), 10)).toEqual({ ok: false, status: 400 })
  })
})
