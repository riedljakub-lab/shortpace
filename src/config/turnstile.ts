/**
 * Cloudflare Turnstile site key (public by design). Empty = no bot check: local development,
 * tests, and the browser-only site. The secret half lives in Supabase's captcha settings.
 */
export const TURNSTILE_SITE_KEY: string = String(import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '')
