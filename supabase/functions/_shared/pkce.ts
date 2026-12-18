// OAuth 2.0 PKCE (RFC 7636) with the S256 method, plus the random `state` that ties a
// login to the runner who started it.
import { toBase64url } from './base64url.ts'

const random = (bytes: number) => toBase64url(crypto.getRandomValues(new Uint8Array(bytes)))

/** 43 characters from 32 random bytes: the shortest verifier the RFC allows, at full strength. */
export const newVerifier = () => random(32)

/** Unguessable and used once; it is the only thing that links Garmin's redirect to a runner. */
export const newState = () => random(32)

export async function challengeFor(verifier: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return toBase64url(new Uint8Array(hash))
}
