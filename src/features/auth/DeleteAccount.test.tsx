import type { SupabaseClient } from '@supabase/supabase-js'
import { useState } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { configureAxe } from 'vitest-axe'
import * as matchers from 'vitest-axe/matchers'
import { AuthProvider } from '../../auth/AuthProvider'
import { AuthContext, useAuth, type AuthContextValue } from '../../auth/authContext'
import { DeleteAccount } from './DeleteAccount'
import { LoginPage } from './LoginPage'

function Harness({
  deleteAccount,
  status,
}: {
  deleteAccount: AuthContextValue['deleteAccount']
  status: string
}) {
  // Like the real thing: once the login is gone, the status turns to "out".
  const [now, setNow] = useState(status)
  const value = {
    status: now,
    account: { nickname: 'Sam_R', realName: 'Sam', isCoach: false },
    logIn: async () => null,
    deleteAccount: async (n: string) => {
      const problem = await deleteAccount(n)
      if (!problem) setNow('out')
      return problem
    },
  } as unknown as AuthContextValue
  return (
    <AuthContext value={value}>
      <MemoryRouter initialEntries={['/settings']}>
        <Routes>
          <Route path="/settings" element={<DeleteAccount />} />
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </MemoryRouter>
    </AuthContext>
  )
}

function show(deleteAccount: AuthContextValue['deleteAccount'], status = 'in') {
  render(<Harness deleteAccount={deleteAccount} status={status} />)
}

const open = () => fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }))
const typeName = (v: string) =>
  fireEvent.change(screen.getByLabelText(/Type your nickname/), { target: { value: v } })
const confirm = () => screen.getByRole('button', { name: 'Delete my account for good' })

expect.extend(matchers)
const axe = configureAxe({ rules: { 'color-contrast': { enabled: false } } })

describe('Delete my account (screen)', () => {
  it('passes the axe check, closed and open', async () => {
    show(async () => null)
    expect(await axe(document.body)).toHaveNoViolations()
    open()
    expect(await axe(document.body)).toHaveNoViolations()
  })

  it('shows nothing when logged out or in the browser', () => {
    show(async () => null, 'out')
    expect(screen.queryByRole('heading', { name: 'Delete my account' })).not.toBeInTheDocument()
  })

  it('warns in plain words, including that the other person loses the chat', () => {
    show(async () => null)
    open()
    expect(screen.getByText(/can’t be undone/)).toBeInTheDocument()
    expect(screen.getByText(/disappear for the other person too/)).toBeInTheDocument()
    expect(screen.getByText(/removed within about a day/)).toBeInTheDocument()
    expect(screen.getByText(/Backups/)).toBeInTheDocument()
  })

  it('cannot be confirmed until the nickname is typed (case does not matter)', async () => {
    const del = vi.fn(async () => null)
    show(del)
    open()
    expect(confirm()).toBeDisabled()
    typeName('Sam')
    expect(confirm()).toBeDisabled()
    typeName(' sam_r ')
    expect(confirm()).toBeEnabled()
    await act(async () => fireEvent.click(confirm()))
    expect(del).toHaveBeenCalledWith(' sam_r ')
  })

  it('after deleting, goes to log in and says the account is gone', async () => {
    show(async () => null)
    open()
    typeName('Sam_R')
    await act(async () => fireEvent.click(confirm()))
    expect(await screen.findByText('Your account is deleted.')).toBeInTheDocument()
  })

  it('on failure stays, says nothing was deleted, and can try again', async () => {
    const del = vi.fn(async () => 'We couldn’t delete your account. Nothing was deleted.')
    show(del)
    open()
    typeName('Sam_R')
    await act(async () => fireEvent.click(confirm()))
    expect(screen.getByText(/Nothing was deleted/)).toBeInTheDocument()
    expect(confirm()).toBeEnabled()
    expect(screen.queryByText('Your account is deleted.')).not.toBeInTheDocument()
  })

  it('Cancel closes it and forgets what was typed', () => {
    show(async () => null)
    open()
    typeName('Sam_R')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByLabelText(/Type your nickname/)).not.toBeInTheDocument()
    open()
    expect(screen.getByLabelText(/Type your nickname/)).toHaveValue('')
  })
})

function Trigger({ nickname }: { nickname: string }) {
  const { deleteAccount } = useAuth()
  return (
    <button onClick={() => void deleteAccount(nickname).then((r) => (window.__result = r))}>
      go
    </button>
  )
}
declare global {
  interface Window {
    __result?: string | null
  }
}

function fakeClient(rpcError: { code: string } | null) {
  const signOut = vi.fn(async () => ({ error: null }))
  const rpc = vi.fn(async () => ({ data: null, error: rpcError }))
  const client = {
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      signOut,
    },
    rpc,
  } as unknown as SupabaseClient
  return { client, signOut, rpc }
}

describe('Delete my account (login)', () => {
  const run = async (rpcError: { code: string } | null) => {
    const f = fakeClient(rpcError)
    window.__result = undefined
    render(
      <AuthProvider client={f.client}>
        <MemoryRouter>
          <Trigger nickname="Sam" />
        </MemoryRouter>
      </AuthProvider>,
    )
    await act(async () => fireEvent.click(screen.getByText('go')))
    return f
  }

  it('asks the database, then forgets the session here', async () => {
    const f = await run(null)
    expect(f.rpc).toHaveBeenCalledWith('delete_my_account', { p_nickname: 'Sam' })
    expect(f.signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(window.__result).toBeNull()
  })

  it('keeps the session and says so when it fails', async () => {
    const f = await run({ code: 'XX000' })
    expect(f.signOut).not.toHaveBeenCalled()
    expect(window.__result).toMatch(/Nothing was deleted/)
  })

  it('says the nickname is wrong when the database says so', async () => {
    await run({ code: '22023' })
    expect(window.__result).toMatch(/isn’t your nickname/)
  })
})
