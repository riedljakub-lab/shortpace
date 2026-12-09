import type { SupabaseClient } from '@supabase/supabase-js'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router'
import { AuthProvider } from '../../auth/AuthProvider'
import { AccountCard } from './AccountCard'
import { LoginPage } from './LoginPage'

type Listener = (event: string, session: { user: { id: string } } | null) => void

/** A pretend Supabase: two people, and account lookups we can hold back. */
function fakeClient() {
  let emit: Listener = () => undefined
  const held: Record<string, (v: { data: unknown }) => void> = {}
  const signIn = vi.fn(async ({ password }: { email: string; password: string }) => {
    if (password !== 'right-pass-1') return { error: { code: 'invalid_credentials' } }
    emit('SIGNED_IN', { user: { id: 'u1' } })
    return { error: null }
  })
  const client = {
    auth: {
      onAuthStateChange: (cb: Listener) => {
        emit = cb
        queueMicrotask(() => cb('INITIAL_SESSION', null))
        return { data: { subscription: { unsubscribe: () => undefined } } }
      },
      signInWithPassword: signIn,
      signOut: async () => {
        emit('SIGNED_OUT', null)
        return { error: null }
      },
    },
    from: () => ({
      select: () => ({
        eq: (_c: string, id: string) => ({
          maybeSingle: () => new Promise((resolve) => (held[id] = resolve)),
        }),
      }),
    }),
  }
  return {
    client: client as unknown as SupabaseClient,
    signIn,
    emit: (id: string) => act(async () => emit('SIGNED_IN', { user: { id } })),
    answer: (id: string, nickname: string) =>
      act(async () =>
        held[id]?.({ data: { id, nickname, real_name: 'Real Name', is_coach: id === 'u1' } }),
      ),
  }
}

const show = (client: SupabaseClient | null) =>
  render(
    <AuthProvider client={client}>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="login" element={<LoginPage />} />
          {/* Stand-in for the Dashboard, with the account card that Settings shows. */}
          <Route
            index
            element={
              <>
                <h1>Start page</h1>
                <AccountCard />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
const fill = async (password: string) => {
  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: ' a@b.test ' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } })
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Log in' })))
}

describe('login', () => {
  it('logs in to the start page; the account card shows who and logs out', async () => {
    const f = fakeClient()
    show(f.client)
    await fill('right-pass-1')
    expect(f.signIn).toHaveBeenCalledWith({ email: 'a@b.test', password: 'right-pass-1' })
    await f.answer('u1', 'CoachCora')
    expect(screen.getByRole('heading', { level: 1, name: 'Start page' })).toBeInTheDocument()
    expect(screen.getByText('CoachCora')).toBeInTheDocument()
    expect(screen.getByText('Runner and coach')).toBeInTheDocument()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Log out' })))
    expect(screen.queryByText('CoachCora')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
  })

  it('does not reveal whether the email exists, and clears the password', async () => {
    const f = fakeClient()
    show(f.client)
    await fill('wrong')
    expect(screen.getByRole('alert')).toHaveTextContent('Wrong email or password.')
    expect(screen.getByLabelText('Password')).toHaveValue('')
  })

  it('asks for both fields before contacting the server', async () => {
    const f = fakeClient()
    show(f.client)
    await fill('')
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your email and password.')
    expect(f.signIn).not.toHaveBeenCalled()
  })

  it('never shows the previous person when a late answer arrives', async () => {
    const f = fakeClient()
    show(f.client)
    await fill('right-pass-1')
    await f.emit('u2')
    await f.answer('u1', 'CoachCora')
    expect(screen.queryByText('CoachCora')).not.toBeInTheDocument()
    await f.answer('u2', 'HillHugo')
    expect(screen.getByText('HillHugo')).toBeInTheDocument()
  })

  it('says so when no backend is configured', () => {
    show(null)
    expect(screen.getByText('Login isn’t available in this build.')).toBeInTheDocument()
  })
})
