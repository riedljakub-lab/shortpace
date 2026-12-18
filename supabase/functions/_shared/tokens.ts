// Garmin tokens are stored encrypted (AES-256-GCM). The key exists only in the functions'
// secrets, so a copy of the database alone reveals no token.
import { fromBase64url, toBase64url } from './base64url.ts'

const IV_BYTES = 12

/** The key from its secret: 32 random bytes in base64 (`openssl rand -base64 32`). */
export function tokenKey(secret: string | undefined): Promise<CryptoKey> {
  const raw = secret
    ? fromBase64url(secret.trim().replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''))
    : null
  if (!raw || raw.length !== 32) {
    return Promise.reject(new Error('The token key must be 32 bytes in base64'))
  }
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

/**
 * `owner` (the account id) is bound into the seal: a token copied onto another account's row
 * can't be opened there.
 */
export async function seal(token: string, owner: string, key: CryptoKey): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(owner) },
    key,
    new TextEncoder().encode(token),
  )
  const out = new Uint8Array(IV_BYTES + sealed.byteLength)
  out.set(iv)
  out.set(new Uint8Array(sealed), IV_BYTES)
  return toBase64url(out)
}

/** null when the seal was changed, belongs to another owner, or was made with another key. */
export async function unseal(
  sealed: string,
  owner: string,
  key: CryptoKey,
): Promise<string | null> {
  const bytes = fromBase64url(sealed)
  if (!bytes || bytes.length <= IV_BYTES) return null
  try {
    const plain = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: bytes.slice(0, IV_BYTES),
        additionalData: new TextEncoder().encode(owner),
      },
      key,
      bytes.slice(IV_BYTES),
    )
    return new TextDecoder().decode(plain)
  } catch {
    return null
  }
}
