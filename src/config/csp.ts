// The browser security policy (Content-Security-Policy). GitHub Pages can't send headers, so it
// goes into index.html as a <meta> tag at build time. It tells the browser to run only our own
// scripts and Cloudflare's bot check, and to talk only to our own site and the Supabase backend,
// so injected code can't load more code or send data somewhere else.

const TURNSTILE = 'https://challenges.cloudflare.com'

/** The Supabase address as https and wss origins; nothing when the app runs without a backend. */
function backend(supabaseUrl: string): string[] {
  if (!supabaseUrl) return []
  const url = new URL(supabaseUrl)
  const local = url.hostname === '127.0.0.1' || url.hostname === 'localhost'
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    throw new Error('VITE_SUPABASE_URL must use https')
  }
  const socket = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return [url.origin, `${socket}//${url.host}`]
}

export function contentSecurityPolicy(supabaseUrl: string): string {
  const rules: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", TURNSTILE],
    'style-src': ["'self'"],
    // Runner pictures are drawn as data: images; voice messages and exports are blob: URLs.
    'img-src': ["'self'", 'data:', 'blob:'],
    'media-src': ["'self'", 'blob:'],
    'font-src': ["'self'", 'data:'],
    'connect-src': ["'self'", ...backend(supabaseUrl)],
    'frame-src': [TURNSTILE],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  }
  return Object.entries(rules)
    .map(([name, sources]) => `${name} ${sources.join(' ')}`)
    .join('; ')
}
