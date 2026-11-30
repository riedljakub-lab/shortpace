import { createClient } from '@supabase/supabase-js'

// Only the public key is ever in the browser. What it may read is decided by the
// database rules in supabase/migrations, not by this app.
const url: unknown = import.meta.env.VITE_SUPABASE_URL
const key: unknown = import.meta.env.VITE_SUPABASE_KEY

/** Null when no backend is configured (tests, or the old single-user build). */
export const supabase =
  typeof url === 'string' && url && typeof key === 'string' && key ? createClient(url, key) : null
