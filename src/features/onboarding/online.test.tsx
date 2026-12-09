import type { SupabaseClient } from '@supabase/supabase-js'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import messy from '../../../fixtures/garmin-english-messy.csv?raw'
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
    confirm: false, // the server wants the emailed link clicked before there is a session
    resend: null as Result | null,
  }
  const session = { user: { id: 'u1' } }
  const signUp = vi.fn(async (args: unknown) => {
    void args
    if (state.signUp) return { data: { session: null }, ...state.signUp }
    if (state.confirm) return { data: { session: null }, error: null }
    emit('SIGNED_IN', session)
    return { data: { session }, error: null }
  })
  const resend = vi.fn(async (args: unknown) => {
    void args
    return state.resend ?? { error: null }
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
      resend,
    },
    rpc,
    from,
    ...noLive,
  } as unknown as SupabaseClient
  const created = () => rpc.mock.calls.filter(([name]) => name === 'create_account')
  /** What clicking the emailed link does: the login now has a session. */
  const clickLink = () => act(async () => emit('SIGNED_IN', session))
  return { state, signUp, resend, rpc, client, created, loggedIn, clickLink }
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
  // With a login already, the first screen is the first question.
  await screen.findByRole('heading', { name: b.loggedIn ? 'Your runner' : 'Create your login' })
}
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) =>
  act(async () => fireEvent.click(screen.getByRole('button', { name })))
const choose = (name: string | RegExp) => fireEvent.click(screen.getByRole('radio', { name }))

/** Step one: email and password. */
async function makeLogin() {
  type('Email', ' new@shortpace.test ')
  type('Password', 'test-value-12')
  await press('Next')
}
/** All the questions, up to the last step (the 18+ box). */
async function answerQuestions() {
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
  await screen.findByRole('heading', { name: 'Almost there' })
}
const tickAdult = () => fireEvent.click(screen.getByRole('checkbox', { name: 'I’m 18 or older' }))
const tickConsent = () =>
  fireEvent.click(screen.getByRole('checkbox', { name: /I agree to the privacy notice/ }))
const tickBoth = () => {
  tickAdult()
  tickConsent()
}

beforeEach(() => localStorage.clear())

describe('a Garmin file while making an account', () => {
  it('shows no beats or intensity, keeps no heart rate, and says so', async () => {
    const b = backend()
    await open(b)
    await makeLogin()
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
    choose('Yes')
    const file = new File([messy], 'Activities.csv', { type: 'text/csv' })
    await act(async () =>
      fireEvent.change(screen.getByLabelText('Choose a Garmin CSV export'), {
        target: { files: [file] },
      }),
    )
    await screen.findByRole('heading', { name: /found$/ })
    const table = screen.getByRole('table')
    expect(within(table).queryByText('Beats')).not.toBeInTheDocument()
    expect(within(table).queryByText('Intensity')).not.toBeInTheDocument()
    expect(within(table).queryByText(/bpm/)).not.toBeInTheDocument()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /^Yes, use/ })))
    expect(screen.getByText(/Heart rate isn’t stored in accounts/)).toBeInTheDocument()
  })
})

describe('creating an account', () => {
  it('makes the login first, then the account, then opens Home as the new person', async () => {
    const b = backend()
    await open(b)
    await makeLogin()
    expect(b.signUp).toHaveBeenCalledWith({
      email: 'new@shortpace.test',
      password: 'test-value-12',
      // Emailed links lead back to the app's front door.
      options: { emailRedirectTo: expect.stringMatching(/^https?:\/\//) },
    })
    await screen.findByRole('heading', { name: 'Your runner' })
    expect(b.created()).toHaveLength(0) // not before the questions are answered
    await answerQuestions()
    tickBoth()
    await press('Create account')
    expect(await screen.findByText('Home screen')).toBeInTheDocument()
    expect(b.created()[0]?.[1]).toMatchObject({
      p: { nickname: 'Tester', adult: true, consent: 1 },
    })
    expect(JSON.stringify(b.created())).not.toContain('test-value-12')
    expect(localStorage.length).toBe(0) // nothing of the account stays in the browser
  })

  it('asks for a valid email and password before it sends anything', async () => {
    const b = backend()
    await open(b)
    type('Email', 'nope')
    type('Password', 'short')
    await press('Next')
    expect(screen.getByText('Enter your email address.')).toBeInTheDocument()
    expect(
      screen.getByText(/at least 10 characters/i, { selector: '[id$="error"]' }),
    ).toBeInTheDocument()
    expect(b.signUp).not.toHaveBeenCalled()
  })

  it('needs the 18+ box, and sends nothing without it', async () => {
    const b = backend()
    await open(b)
    await makeLogin()
    await answerQuestions()
    await press('Create account')
    expect(screen.getByText(/18 or older\./)).toBeInTheDocument()
    expect(b.created()).toHaveLength(0)
  })

  it('needs the privacy box too, and sends nothing without it', async () => {
    const b = backend()
    await open(b)
    await makeLogin()
    await answerQuestions()
    tickAdult()
    await press('Create account')
    expect(screen.getByText(/agree to the privacy notice to make an account/)).toBeInTheDocument()
    expect(b.created()).toHaveLength(0)
    tickConsent()
    await press('Create account')
    expect(b.created()).toHaveLength(1)
  })

  it('a double press on the last step creates once', async () => {
    const b = backend()
    await open(b)
    await makeLogin()
    await answerQuestions()
    tickBoth()
    const form = screen.getByRole('checkbox', { name: 'I’m 18 or older' }).closest('form')
    await act(async () => {
      fireEvent.submit(form as HTMLFormElement)
      fireEvent.submit(form as HTMLFormElement)
    })
    expect(b.signUp).toHaveBeenCalledTimes(1)
    expect(b.created()).toHaveLength(1)
  })

  it('says a nickname is taken in the first question', async () => {
    const b = backend()
    b.state.taken = true
    await open(b)
    await makeLogin()
    await screen.findByRole('heading', { name: 'Your runner' })
    type('Nickname', 'Tester')
    choose('Women')
    await press('Next')
    expect(screen.getByText(/nickname is taken/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Your runner' })).toBeInTheDocument()
  })

  it('an email that already has a login stays on the first step with its words', async () => {
    const b = backend()
    b.state.signUp = { error: { code: 'user_already_exists', message: '' } }
    await open(b)
    await makeLogin()
    expect(screen.getByText(/already a login with this email/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Create your login' })).toBeInTheDocument()
    expect(screen.getByLabelText('Email')).toHaveValue('new@shortpace.test')
    expect(b.created()).toHaveLength(0)
  })

  it('if the account fails, answers stay and a retry does not sign up again', async () => {
    const b = backend()
    b.state.create = { error: { message: 'down' } }
    await open(b)
    await makeLogin()
    await answerQuestions()
    tickBoth()
    await press('Create account')
    expect(screen.getByText(/Your answers are still here/)).toBeInTheDocument()
    b.state.create = null
    await press('Create account')
    expect(await screen.findByText('Home screen')).toBeInTheDocument()
    expect(b.signUp).toHaveBeenCalledTimes(1)
  })

  it('a nickname taken at the last moment goes back to the nickname', async () => {
    const b = backend()
    b.state.create = { error: { code: '23505', message: '' } }
    await open(b)
    await makeLogin()
    await answerQuestions()
    tickBoth()
    await press('Create account')
    expect(screen.getByRole('heading', { name: 'Your runner' })).toBeInTheDocument()
    expect(screen.getByText(/just taken/)).toBeInTheDocument()
  })

  it('leaving after only the login was made never hides that login', async () => {
    const b = backend()
    b.state.create = { error: { message: 'down' } }
    await open(b)
    await makeLogin()
    await answerQuestions()
    tickBoth()
    await press('Create account')
    await act(async () => fireEvent.click(screen.getByText('leave')))
    fireEvent.click(await screen.findByText('leave'))
    expect(await screen.findByText('Finish it now')).toBeInTheDocument()
  })

  it('finishes an account whose login was made on an earlier visit', async () => {
    const b = backend(true)
    await open(b)
    await answerQuestions()
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()
    tickBoth()
    await press('Create account')
    expect(await screen.findByText('Home screen')).toBeInTheDocument()
    expect(b.signUp).not.toHaveBeenCalled()
  })
})

describe('a server that wants the email confirmed', () => {
  it('waits for the link, keeps no password, and goes on once it is clicked', async () => {
    const b = backend()
    b.state.confirm = true
    await open(b)
    await makeLogin()
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument()
    expect(screen.getByText('new@shortpace.test')).toBeInTheDocument()
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()
    expect(b.created()).toHaveLength(0)
    // The link is opened (here, or in another tab of this browser): the questions start.
    await b.clickLink()
    expect(await screen.findByRole('heading', { name: 'Your runner' })).toBeInTheDocument()
  })

  it('can send the email again, and says so when that fails', async () => {
    const b = backend()
    b.state.confirm = true
    await open(b)
    await makeLogin()
    await press('Send it again')
    expect(b.resend).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'signup', email: 'new@shortpace.test' }),
    )
    expect(await screen.findByText('We sent it again.')).toBeInTheDocument()
    b.state.resend = { error: { message: 'rate limit' } }
    await press('Send it again')
    expect(await screen.findByText(/couldn’t send the email/)).toBeInTheDocument()
  })

  it('lets you fix a mistyped address', async () => {
    const b = backend()
    b.state.confirm = true
    await open(b)
    await makeLogin()
    await press('Use a different email')
    expect(await screen.findByRole('heading', { name: 'Create your login' })).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toHaveValue('') // never kept
  })
})
