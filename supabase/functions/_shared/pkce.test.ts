import { describe, expect, it } from 'vitest'
import { challengeFor, newState, newVerifier } from './pkce.ts'

describe('PKCE', () => {
  it('matches the example in RFC 7636, appendix B', async () => {
    expect(await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    )
  })

  it('makes verifiers and states the RFC accepts, different every time', () => {
    const made = Array.from({ length: 50 }, () => [newVerifier(), newState()]).flat()
    for (const value of made) expect(value).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(new Set(made).size).toBe(made.length)
  })
})
