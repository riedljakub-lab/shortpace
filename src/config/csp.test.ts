import { describe, expect, it } from 'vitest'
import { contentSecurityPolicy } from './csp'

const rule = (policy: string, name: string) =>
  policy.split('; ').find((r) => r.startsWith(`${name} `)) ?? ''

describe('content security policy', () => {
  it('lets the app talk to its Supabase backend over https and websockets, and nowhere else', () => {
    const policy = contentSecurityPolicy('https://abc.supabase.co')
    expect(rule(policy, 'connect-src')).toBe(
      "connect-src 'self' https://abc.supabase.co wss://abc.supabase.co",
    )
  })

  it('runs only our own scripts and the bot check, never inline code or eval', () => {
    const policy = contentSecurityPolicy('https://abc.supabase.co')
    expect(rule(policy, 'script-src')).toBe("script-src 'self' https://challenges.cloudflare.com")
    expect(policy).not.toMatch(/unsafe-inline|unsafe-eval|\*/)
    expect(rule(policy, 'object-src')).toBe("object-src 'none'")
  })

  it('works without a backend', () => {
    expect(rule(contentSecurityPolicy(''), 'connect-src')).toBe("connect-src 'self'")
  })

  it('allows plain http only for a backend on this computer', () => {
    expect(rule(contentSecurityPolicy('http://127.0.0.1:54321'), 'connect-src')).toBe(
      "connect-src 'self' http://127.0.0.1:54321 ws://127.0.0.1:54321",
    )
    expect(() => contentSecurityPolicy('http://abc.supabase.co')).toThrow(/https/)
  })
})
