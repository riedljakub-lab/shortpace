import { afterEach, describe, expect, it, vi } from 'vitest'

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn(() => ({})) }))
vi.mock('@supabase/supabase-js', () => ({ createClient }))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
  createClient.mockClear()
})

describe('the Supabase client', () => {
  it('has no client without settings (the browser-only build)', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    vi.stubEnv('VITE_SUPABASE_KEY', '')
    const { supabase } = await import('./supabase')
    expect(supabase).toBeNull()
    expect(createClient).not.toHaveBeenCalled()
  })

  it('uses PKCE, so emailed links come back as ?code= and never after a #', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:54321')
    vi.stubEnv('VITE_SUPABASE_KEY', 'public-key')
    await import('./supabase')
    expect(createClient).toHaveBeenCalledWith(
      'http://127.0.0.1:54321',
      'public-key',
      expect.objectContaining({ auth: expect.objectContaining({ flowType: 'pkce' }) }),
    )
  })
})
