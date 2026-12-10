import type { SupabaseClient } from '@supabase/supabase-js'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthProvider'
import { LoginPage } from './LoginPage'
import { RecoveryRedirect } from './RecoveryRedirect'
import { ResetPage } from './ResetPage'

type Listener = (event: string, session: { user: { id: string } } | null) => void
type Failure = { code?: string; message: string } | null

/** A pretend Supabase that can send reset links and change a password. */
function fakeClient() {
  let emit: Listener = () => undefined
  const state = { sendError: null as Failure, updateError: null as Failure }
  const resetPasswordForEmail = vi.fn(async (email: string, options: object) => {
    void email
    void options
    return { error: state.sendError }
  })
  const updateUser = vi.fn(async (attributes: object) => {
    void attributes
    return { error: state.updateError }
  })
  const client = {
    auth: {
      onAuthStateChange: (cb: Listener) => {
        emit = cb
        queueMicrotask(() => cb('INITIAL_SESSION', null))
        return { data: { subscription: { unsubscribe: () => undefined } } }
      },
      resetPasswordForEmail,
      updateUser,
    },
    // After the link the person is logged in; their account lookup is not what is tested here.
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => new Promise(() => undefined) }) }),
    }),
  }
  return {
    state,
    resetPasswordForEmail,
    updateUser,
    client: client as unknown as SupabaseClient,
    /** What opening the emailed link does. */
    openLink: () =>
      act(async () => {
        emit('SIGNED_IN', { user: { id: 'u1' } })
        emit('PASSWORD_RECOVERY', { user: { id: 'u1' } })
      }),
  }
}

function show(client: SupabaseClient | null, at = '/reset') {
  render(
    <AuthProvider client={client}>
      <MemoryRouter initialEntries={[at]}>
        <RecoveryRedirect />
        <Routes>
          <Route path="reset" element={<ResetPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route index element={<h1>Dashboard</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
}
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) =>
  act(async () => fireEvent.click(screen.getByRole('button', { name })))

describe('asking for a reset link', () => {
  it('sends the link and says the same thing for any address', async () => {
    const f = fakeClient()
    show(f.client)
    type('Email', ' runner@shortpace.test ')
    await press('Send me a link')
    expect(f.resetPasswordForEmail).toHaveBeenCalledWith(
      'runner@shortpace.test',
      expect.objectContaining({ redirectTo: expect.stringContaining('http') }),
    )
    // No "no such login": nobody can probe who has an account.
    expect(await screen.findByText(/has a login, we sent a link/)).toBeInTheDocument()
  })

  it('needs something that looks like an email, and sends nothing without it', async () => {
    const f = fakeClient()
    show(f.client)
    type('Email', 'nope')
    await press('Send me a link')
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument()
    expect(f.resetPasswordForEmail).not.toHaveBeenCalled()
  })

  it('says so when the email could not be sent, and lets you try again', async () => {
    const f = fakeClient()
    f.state.sendError = { message: 'rate limit' }
    show(f.client)
    type('Email', 'runner@shortpace.test')
    await press('Send me a link')
    expect(await screen.findByText(/couldn’t send the email/)).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
  })

  it('is reachable from the login page', async () => {
    show(fakeClient().client, '/login')
    expect(await screen.findByRole('link', { name: 'Forgot your password?' })).toHaveAttribute(
      'href',
      '#/reset',
    )
  })

  it('says login is not available in a build without accounts', () => {
    show(null)
    expect(screen.getByText(/Login isn’t available/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
  })
})

describe('after opening the link', () => {
  it('goes to the new-password form from wherever the link lands', async () => {
    const f = fakeClient()
    show(f.client, '/')
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument()
    await f.openLink()
    expect(
      await screen.findByRole('heading', { name: 'Choose a new password' }),
    ).toBeInTheDocument()
  })

  it('refuses a weak password and sends nothing', async () => {
    const f = fakeClient()
    show(f.client)
    await f.openLink()
    type('New password', 'short1')
    await press('Save password')
    expect(
      screen.getByText(/at least 10 characters/i, { selector: '[id$="-error"]' }),
    ).toBeInTheDocument()
    expect(f.updateUser).not.toHaveBeenCalled()
  })

  it('saves a good password and clears the field', async () => {
    const f = fakeClient()
    show(f.client)
    await f.openLink()
    type('New password', 'fresh-pass-12')
    await press('Save password')
    expect(f.updateUser).toHaveBeenCalledWith({ password: 'fresh-pass-12' })
    expect(await screen.findByText(/Your password is changed/)).toBeInTheDocument()
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument()
  })

  it('explains an old password, and keeps the form for another try', async () => {
    const f = fakeClient()
    f.state.updateError = { code: 'same_password', message: '' }
    show(f.client)
    await f.openLink()
    type('New password', 'fresh-pass-12')
    await press('Save password')
    expect(await screen.findByText(/haven’t used for this login/)).toBeInTheDocument()
    expect(screen.getByLabelText('New password')).toHaveValue('') // never kept
  })
})
