import { createClient } from '@supabase/supabase-js'

// Only the public key is ever in the browser. What it may read is decided by the
// database rules in supabase/migrations, not by this app.
const url: unknown = import.meta.env.VITE_SUPABASE_URL
const key: unknown = import.meta.env.VITE_SUPABASE_KEY

/** A server that never answers must become an error, not an endless "Loading…". */
function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit) {
  // A recording on a slow phone connection needs longer than a few rows of data.
  const address = input instanceof Request ? input.url : String(input)
  const timeout = AbortSignal.timeout(address.includes('/storage/') ? 90_000 : 15_000)
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout
  return fetch(input, { ...init, signal })
}

/** Null when no backend is configured (tests, or the old single-user build). */
export const supabase =
  typeof url === 'string' && url && typeof key === 'string' && key
    ? createClient(url, key, {
        // PKCE: emailed links come back as `?code=…`. The default puts the tokens after a `#`,
        // which the hash router would read as a page address.
        auth: { flowType: 'pkce' },
        global: { fetch: fetchWithTimeout },
      })
    : null
