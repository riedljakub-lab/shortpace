import type { SupabaseClient } from '@supabase/supabase-js'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthProvider'
import { DataGate } from '../../data/DataGate'
import { AccountCard } from '../auth/AccountCard'
import { LoginPage } from '../auth/LoginPage'
import { OnboardingPage } from './OnboardingPage'

/** No live connection in tests. */
const channel = { on: () => channel, subscribe: () => channel }
const noLive = { channel: () => channel, removeChannel: () => undefined }

type Listener = (event: string, session: { user: { id: string } } | null) => void
type Result = { data?: unknown; error: { code?: string; message: string } | null }

/** A pretend backend that remembers whether the account exists. */
function backend(loggedIn = false) {
  let emit: Listener = () => undefined
  const state = {
    account: false,
    taken: false,
    create: null as Result | null,
    signUp: null as Result | null,
  }
  const session = { user: { id: 'u1' } }
  const signUp = vi.fn(async () => {
    if (state.signUp) return { data: { session: null }, ...state.signUp }
    emit('SIGNED_IN', session)
    return { data: { session }, error: null }
  })
  const rpc = vi.fn(async (name: string, args: Record<string, unknown>): Promise<Result> => {
    void args
    if (name === 'nickname_free') return { data: !state.taken, error: null }
    if (name !== 'create_account') return { data: null, error: null }
    if (state.create) return state.create
    state.account = true
    return { data: null, error: null }
  })
  const rows: Record<string, Record<string, unknown>> = {
    account: { id: 'u1', nickname: 'Tester', real_name: 'Test Person', is_coach: false },
    runner_profile: {
      sex: 'men',
      birth_year: 1990,
      distance_class: '10k',
      run_days: ['tue', 'sat'],
      long_run_day: 'sat',
      baseline: { kind: 'unknown' },
      longest_run_km: 5,
      can_run_30_min: true,
      ran_regularly_3_months: true,
      goal_pace_s: 330,
      class_chosen_on: '2026-11-30',
    },
  }
  const from = (table: string) => {
    let single = false
    const reply = (): Result => {
      const row = state.account ? rows[table] : undefined
      return { data: single ? (row ?? null) : [], error: null }
    }
    const q = {
      select: () => q,
      eq: () => q,
      order: () => q,
      gte: () => q,
      range: () => q,
      maybeSingle: () => ((single = true), q),
      then: (ok: (r: Result) => unknown) => Promise.resolve(reply()).then(ok),
    }
    return q
  }
  const client = {
    auth: {
      onAuthStateChange: (cb: Listener) => {
        emit = cb
        queueMicrotask(() => cb('INITIAL_SESSION', loggedIn ? session : null))
        return { data: { subscription: { unsubscribe: () => undefined } } }
      },
      signUp,
    },
    rpc,
    from,
    ...noLive,
  } as unknown as SupabaseClient
  const created = () => rpc.mock.calls.filter(([name]) => name === 'create_account')
  return { state, signUp, rpc, client, created }
}

async function open(b: ReturnType<typeof backend>) {
  render(
    <AuthProvider client={b.client}>
      <DataGate client={b.client}>
        <MemoryRouter initialEntries={['/onboarding']}>
          <Link to="/settings">leave</Link>
          <Routes>
            <Route path="onboarding" element={<OnboardingPage />} />
            <Route path="login" element={<LoginPage />} />
            <Route path="settings" element={<AccountCard />} />
            <Route index element={<h1>Home screen</h1>} />
          </Routes>
        </MemoryRouter>
      </DataGate>
    </AuthProvider>,
  )
  await screen.findByRole('heading', { name: 'Your runner' })
}
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) =>
  act(async () => fireEvent.click(screen.getByRole('button', { name })))
const choose = (name: string | RegExp) => fireEvent.click(screen.getByRole('radio', { name }))

async function toLogin() {
  type('Nickname', 'Tester')
  choose('Women')
  await press('Next')
  choose(/^10K/)
  type(/Goal pace/, '5:40')
  type('Real name', 'Test Person')
  await press('Next')
  fireEvent.click(screen.getByRole('button', { name: /^Birth year/ }))
  fireEvent.click(screen.getByRole('button', { name: '1990' }))
  for (const d of ['Tuesday', 'Saturday'])
    fireEvent.click(screen.getByRole('checkbox', { name: d }))
  await press('Next')
  choose(/^Universal/)
  choose('No')
  await press('Next')
  type(/Longest run/, '5')
  for (const yes of screen.getAllByRole('radio', { name: 'Yes' })) fireEvent.click(yes)
  choose(/^I don’t know/)
  await press('Next')
  await press('Next') // reality check
}
async function fillLogin() {
  type('Email', ' new@shortpace.test ')
  type('Password', 'test-value-12')
  fireEvent.click(screen.getByRole('checkbox', { name: 'I’m 18 or older' }))
}

beforeEach(() => localStorage.clear())

describe('creating an account', () => {
  it('makes login and account, then opens Home as the new person', async () => {
    const b = backend()
    await open(b)
    await toLogin()
    await fillLogin()
    await press('Create account')
    expect(await screen.findByText('Home screen')).toBeInTheDocument()
    expect(b.signUp).toHaveBeenCalledWith({
      email: 'new@shortpace.test',
      password: 'test-value-12',
    })
    expect(b.created()[0]?.[1]).toMatchObject({ p: { nickname: 'Tester', adult: true } })
    expect(JSON.stringify(b.created())).not.toContain('test-value-12')
    expect(localStorage.length).toBe(0) // nothing of the account stays in the browser
  })

  it('needs the 18+ box, and sends nothing without it', async () => {
    const b = backend()
    await open(b)
    await toLogin()
    type('Email', 'new@shortpace.test')
    type('Password', 'test-value-12')
    await press('Create account')
    expect(screen.getByText(/18 or older\./)).toBeInTheDocument()
    expect(b.signUp).not.toHaveBeenCalled()
  })

  it('a double press creates once', async () => {
    const b = backend()
    await open(b)
    await toLogin()
    await fillLogin()
    const form = screen.getByLabelText('Email').closest('form') as HTMLFormElement
    await act(async () => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    expect(b.signUp).toHaveBeenCalledTimes(1)
    expect(b.created()).toHaveLength(1)
  })

  it('says a nickname is taken in the first step', async () => {
    const b = backend()
    b.state.taken = true
    await open(b)
    type('Nickname', 'Tester')
    choose('Women')
    await press('Next')
    expect(screen.getByText(/nickname is taken/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Your runner' })).toBeInTheDocument()
  })

  it('an email that already exists keeps every answer', async () => {
    const b = backend()
    b.state.signUp = { error: { code: 'user_already_exists', message: '' } }
    await open(b)
    await toLogin()
    await fillLogin()
    await press('Create account')
    expect(screen.getByText(/already a login with this email/)).toBeInTheDocument()
    expect(b.created()).toHaveLength(0)
    await press('Back')
    expect(screen.getByRole('heading', { name: 'Reality check' })).toBeInTheDocument()
  })

  it('if only the login was made, answers stay and a retry does not sign up again', async () => {
    const b = backend()
    b.state.create = { error: { message: 'down' } }
    await open(b)
    await toLogin()
    await fillLogin()
    await press('Create account')
    expect(screen.getByText(/Your answers are still here/)).toBeInTheDocument()
    expect(screen.getByText(/login already exists/)).toBeInTheDocument()
    b.state.create = null
    await press('Create account')
    expect(await screen.findByText('Home screen')).toBeInTheDocument()
    expect(b.signUp).toHaveBeenCalledTimes(1)
  })

  it('a nickname taken at the last moment goes back to the nickname', async () => {
    const b = backend()
    b.state.create = { error: { code: '23505', message: '' } }
    await open(b)
    await toLogin()
    await fillLogin()
    await press('Create account')
    expect(screen.getByRole('heading', { name: 'Your runner' })).toBeInTheDocument()
    expect(screen.getByText(/just taken/)).toBeInTheDocument()
  })

  it('leaving after only the login was made never hides that login', async () => {
    const b = backend()
    b.state.create = { error: { message: 'down' } }
    await open(b)
    await toLogin()
    await fillLogin()
    await press('Create account')
    await act(async () => fireEvent.click(screen.getByText('leave')))
    fireEvent.click(await screen.findByText('leave'))
    expect(await screen.findByText('Finish it now')).toBeInTheDocument()
  })

  it('finishes an account whose login was made on an earlier visit', async () => {
    const b = backend(true)
    await open(b)
    await toLogin()
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('checkbox', { name: 'I’m 18 or older' }))
    await press('Create account')
    expect(await screen.findByText('Home screen')).toBeInTheDocument()
    expect(b.signUp).not.toHaveBeenCalled()
  })
})
