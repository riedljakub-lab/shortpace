import type { SupabaseClient } from '@supabase/supabase-js'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from './AuthProvider'
import { AuthContext, useAuth, type AuthContextValue } from './authContext'
import { useCaptcha } from './captcha'

// Pretend the site has a Turnstile key, so the screens show the check.
vi.mock('../config/turnstile', () => ({ TURNSTILE_SITE_KEY: 'site-key' }))
const { LoginPage } = await import('../features/auth/LoginPage')

/** A stand-in for Cloudflare's script: every new box hands out the next token, unless told to fail. */
function fakeTurnstile({ failFirst = false } = {}) {
  let n = 0
  const removed: string[] = []
  let last: { callback: (t: string) => void; 'error-callback': () => void } | null = null
  window.turnstile = {
    render: vi.fn(
      (_el, options: { callback: (t: string) => void; 'error-callback': () => void }) => {
        n += 1
        last = options
        const token = `token-${n}`
        queueMicrotask(() =>
          failFirst && n === 1 ? options['error-callback']() : options.callback(token),
        )
        return `w${n}`
      },
    ),
    remove: (id: string) => void removed.push(id),
    reset: () => {
      n += 1
      const token = `token-${n}`
      queueMicrotask(() => last?.callback(token))
    },
  }
  return { removed }
}

beforeEach(() => fakeTurnstile())
afterEach(() => {
  delete window.turnstile
})

function Probe({ siteKey }: { siteKey: string }) {
  const c = useCaptcha(siteKey)
  return (
    <div>
      {c.widget}
      <p>ready: {String(c.ready)}</p>
      <p>token: {c.token ?? 'none'}</p>
      <button onClick={c.reset}>reset</button>
    </div>
  )
}

describe('useCaptcha', () => {
  it('without a site key there is no check at all', () => {
    render(<Probe siteKey="" />)
    expect(screen.getByText('ready: true')).toBeInTheDocument()
    expect(screen.getByText('token: none')).toBeInTheDocument()
    expect(window.turnstile?.render).not.toHaveBeenCalled()
  })

  it('with a key it waits for the token, and a reset asks for a fresh one', async () => {
    render(<Probe siteKey="site-key" />)
    expect(await screen.findByText('token: token-1')).toBeInTheDocument()
    expect(screen.getByText('ready: true')).toBeInTheDocument()
    await act(async () => fireEvent.click(screen.getByText('reset')))
    expect(await screen.findByText('token: token-2')).toBeInTheDocument()
  })

  it('a failed check says so and offers another go', async () => {
    fakeTurnstile({ failFirst: true })
    render(<Probe siteKey="site-key" />)
    expect(await screen.findByText(/didn’t go through/)).toBeInTheDocument()
    expect(screen.queryByText(/didn’t load/)).not.toBeInTheDocument()
    expect(screen.getByText('ready: false')).toBeInTheDocument()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Try again' })))
    expect(await screen.findByText('token: token-2')).toBeInTheDocument()
    expect(screen.queryByText(/didn’t go through/)).not.toBeInTheDocument()
  })

  it('a blocked script says how to fix it', async () => {
    delete window.turnstile
    const add = vi.spyOn(document.head, 'append').mockImplementation((node) => {
      queueMicrotask(() => (node as HTMLScriptElement).onerror?.(new Event('error')))
    })
    render(<Probe siteKey="site-key" />)
    expect(await screen.findByText(/didn’t load/)).toBeInTheDocument()
    add.mockRestore()
  })
})

describe('the login screen with the check on', () => {
  it('sends the token with the login, then gets a fresh one', async () => {
    const logIn = vi.fn(async () => 'Wrong email or password.')
    const value = { status: 'out', logIn } as unknown as AuthContextValue
    render(
      <AuthContext value={value}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AuthContext>,
    )
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.test' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pass-123456' } })
    await act(async () => undefined) // the check answers
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Log in' })))
    expect(logIn).toHaveBeenCalledWith('a@b.test', 'pass-123456', 'token-1')
    expect(window.turnstile?.render).toHaveBeenCalledTimes(2)
  })
})

describe('the token reaches Supabase', () => {
  function Run({ act: run }: { act: (a: AuthContextValue) => Promise<unknown> }) {
    const auth = useAuth()
    return (
      <button onClick={() => void run(auth).then((r) => (window.__captchaResult = r))}>go</button>
    )
  }
  function client(error: { code: string } | null = null) {
    const auth = {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      signInWithPassword: vi.fn(async (...args: unknown[]) => (void args, { data: {}, error })),
      signUp: vi.fn(async (...args: unknown[]) => (void args, { data: { session: null }, error })),
      resetPasswordForEmail: vi.fn(async (...args: unknown[]) => (void args, { data: {}, error })),
      resend: vi.fn(async (...args: unknown[]) => (void args, { data: {}, error })),
    }
    return { auth, c: { auth } as unknown as SupabaseClient }
  }
  const go = async (c: SupabaseClient, run: (a: AuthContextValue) => Promise<unknown>) => {
    render(
      <AuthProvider client={c}>
        <Run act={run} />
      </AuthProvider>,
    )
    await act(async () => fireEvent.click(screen.getByText('go')))
  }

  it('on login, sign-up, resend and reset', async () => {
    const { auth, c } = client()
    await go(c, async (a) => {
      await a.logIn('a@b.test', 'p', 't1')
      await a.signUp('a@b.test', 'p', 't2')
      await a.resendConfirmation('a@b.test', 't3')
      await a.sendReset('a@b.test', 't4')
    })
    expect(auth.signInWithPassword.mock.calls[0]).toEqual([
      { email: 'a@b.test', password: 'p', options: { captchaToken: 't1' } },
    ])
    expect(auth.signUp.mock.calls[0]?.[0]).toMatchObject({ options: { captchaToken: 't2' } })
    expect(auth.resend.mock.calls[0]?.[0]).toMatchObject({ options: { captchaToken: 't3' } })
    expect(auth.resetPasswordForEmail.mock.calls[0]?.[1]).toMatchObject({ captchaToken: 't4' })
  })

  it('says so in plain words when the server refuses the check', async () => {
    const { c } = client({ code: 'captcha_failed' })
    await go(c, (a) => a.logIn('a@b.test', 'p', 't1'))
    expect(window.__captchaResult).toMatch(/check that you’re a person/)
  })
})

declare global {
  interface Window {
    __captchaResult?: unknown
  }
}
