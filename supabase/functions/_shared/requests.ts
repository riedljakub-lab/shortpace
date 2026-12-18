// Checks shared by the server functions. Web standards only, so it runs in Deno and in our tests.

/** Compares two secrets without the answer's timing telling how close a guess was. */
export async function sameSecret(given: string | null, expected: string | undefined) {
  if (!given || !expected) return false // a secret that was never set lets nobody in
  const digest = async (text: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  const [a, b] = await Promise.all([digest(given), digest(expected)])
  return a.reduce((diff, byte, i) => diff | (byte ^ (b[i] ?? 0)), 0) === 0
}

export type Body = { ok: true; value: unknown } | { ok: false; status: 400 | 413 }

/** The request's JSON, read only up to `maxBytes`: a bigger body is never held in memory. */
export async function readJson(request: Request, maxBytes: number): Promise<Body> {
  const reader = request.body?.getReader()
  if (!reader) return { ok: false, status: 400 }
  const decoder = new TextDecoder()
  let text = ''
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    // Counted while reading: a Content-Length header can be missing or wrong.
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel()
      return { ok: false, status: 413 }
    }
    text += decoder.decode(value, { stream: true })
  }
  try {
    return { ok: true, value: JSON.parse(text + decoder.decode()) }
  } catch {
    return { ok: false, status: 400 }
  }
}
