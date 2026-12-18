import { describe, expect, it } from 'vitest'
import { fromBase64url, toBase64url } from './base64url.ts'
import { seal, tokenKey, unseal } from './tokens.ts'

// Made-up keys for tests only, in the format `openssl rand -base64 32` prints.
const KEY = btoa(String.fromCharCode(...Array.from({ length: 32 }, (_, i) => i)))
const OTHER = btoa(String.fromCharCode(...Array.from({ length: 32 }, (_, i) => 255 - i)))
const A = '00000000-0000-0000-0000-0000000000a1'
const B = '00000000-0000-0000-0000-0000000000b1'

describe('token sealing', () => {
  it('opens what it sealed, and never shows the token in the seal', async () => {
    const key = await tokenKey(KEY)
    const sealed = await seal('made-up-token', A, key)
    expect(sealed).not.toContain('made-up-token')
    expect(await unseal(sealed, A, key)).toBe('made-up-token')
  })

  it('seals the same token differently each time', async () => {
    const key = await tokenKey(KEY)
    expect(await seal('t', A, key)).not.toBe(await seal('t', A, key))
  })

  it('refuses another owner, another key, a changed seal and rubbish', async () => {
    const key = await tokenKey(KEY)
    const sealed = await seal('made-up-token', A, key)
    expect(await unseal(sealed, B, key)).toBeNull()
    expect(await unseal(sealed, A, await tokenKey(OTHER))).toBeNull()
    const bytes = fromBase64url(sealed) ?? new Uint8Array()
    bytes[bytes.length - 1] = (bytes.at(-1) ?? 0) ^ 1
    expect(await unseal(toBase64url(bytes), A, key)).toBeNull()
    expect(await unseal('not base64!', A, key)).toBeNull()
    expect(await unseal('', A, key)).toBeNull()
  })

  it('refuses a missing or short key', async () => {
    await expect(tokenKey(undefined)).rejects.toThrow()
    await expect(tokenKey(btoa('too short'))).rejects.toThrow()
  })
})
