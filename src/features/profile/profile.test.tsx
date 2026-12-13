import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import { AuthContext, type AuthContextValue } from '../../auth/authContext'
import { DataContext } from '../../data/dataContext'
import type { DataSource, ProfileSaved } from '../../data/dataSource'
import { EMPTY_WALLET } from '../../domain/wallet'
import type { Profile } from '../../domain/types'
import { ProfileProvider } from '../../profile/ProfileProvider'
import { RunsProvider } from '../../runs/RunsProvider'
import { PROFILE_KEY, PROFILE_VERSION } from '../../storage/storage'
import { SAMPLE_PROFILE, sampleRun } from '../../test/fixtures'
import { WalletProvider } from '../../wallet/WalletProvider'
import { MessagesPage } from '../messages/MessagesPage'
import { ProfilePage } from './ProfilePage'
import { applyDraft, draftFrom, draftToUpdate, validateProfile } from './profileDraft'
import { fetchAllPages } from '../../appPages'

beforeAll(fetchAllPages) // pages are fetched on first open; tests don't wait for that
const ACCOUNT = { id: 'a', nickname: 'Tester', realName: 'Test Person', isCoach: true }
const auth = (over: Partial<AuthContextValue> = {}): AuthContextValue => ({
  status: 'in',
  userId: 'a',
  account: ACCOUNT,
  retry: vi.fn(),
  logIn: async () => null,
  logOut: async () => null,
  deleteAccount: async () => null,
  createAccount: async () => ({ error: null }),
  signUp: async () => ({ error: null, needsConfirmation: false }),
  resendConfirmation: async () => null,
  sendReset: async () => null,
  recovering: false,
  setNewPassword: async () => null,
  leaveOnboarding: () => undefined,
  nicknameFree: async () => true,
  ...over,
})

function show(result: () => Promise<ProfileSaved>, profile: Profile = SAMPLE_PROFILE) {
  const updateProfile = vi.fn((changes: object) => (void changes, result()))
  const reload = vi.fn()
  const a = auth()
  const source: DataSource = {
    kind: 'account',
    profile,
    runs: [],
    wallet: EMPTY_WALLET,
    weeks: [],
    coach: null,
    invites: null,
    chat: null,
    events: [],
    bank: {
      settle: async () => null,
      buyRunner: async () => true,
      wearRunner: async () => true,
      switchDistance: async () => true,
      exportAll: async () => ({}),
      loadWeeks: async () => null,
      updateProfile,
    },
    lastSeenLevel: () => 1,
    setLastSeenLevel: () => undefined,
    saveProfile: vi.fn(async () => true),
    deleteProfile: () => undefined,
    addRuns: async () => true,
    deleteRun: async () => true,
    replaceAll: async () => true,
    saveWallet: () => true,
    badges: [],
    keepBadges: () => undefined,
    clearKept: () => undefined,
  }
  const view = render(
    <AuthContext value={a}>
      <DataContext value={{ source, reload }}>
        <ProfileProvider>
          <RunsProvider>
            <WalletProvider>
              <MemoryRouter initialEntries={['/profile']}>
                <Routes>
                  <Route path="profile" element={<ProfilePage />} />
                </Routes>
              </MemoryRouter>
            </WalletProvider>
          </RunsProvider>
        </ProfileProvider>
      </DataContext>
    </AuthContext>,
  )
  return { updateProfile, reload, retry: a.retry, source, view }
}
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const save = () =>
  act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save changes' })))

describe('editing the profile in an account', () => {
  it('starts with what is saved, and sends everything together', async () => {
    const s = show(async () => 'saved')
    expect(screen.getByLabelText('Nickname')).toHaveValue('Tester')
    expect(screen.getByRole('radio', { name: 'Women' })).toBeChecked()
    expect(screen.getByRole('button', { name: /^Birth year 1992/ })).toBeInTheDocument()
    type('Nickname', ' Newname ')
    fireEvent.click(screen.getByRole('radio', { name: 'Men' }))
    expect(screen.getByRole('heading', { name: /^Your runner: / })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Shop' })).toHaveAttribute(
      'href',
      expect.stringMatching(/shop$/),
    )
    await save()
    expect(s.updateProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        nickname: 'Newname',
        real_name: 'Test Person',
        is_coach: true,
        runner: expect.objectContaining({ sex: 'men', birth_year: 1992 }),
      }),
    )
    expect(s.reload).toHaveBeenCalledTimes(1)
    expect(s.retry).toHaveBeenCalledTimes(1) // the header shows the new name
    expect(s.source.saveProfile).not.toHaveBeenCalled() // no half-way save
  })

  it('a double press saves once', async () => {
    const s = show(async () => 'saved')
    const form = screen.getByLabelText('Nickname').closest('form') as HTMLFormElement
    await act(async () => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    expect(s.updateProfile).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['failed', /still here; please try again/],
    ['has-trainees', /stay a coach for now/],
    ['nickname-taken', /nickname is taken/],
  ] as const)('%s: explains, keeps the form, reloads nothing', async (result, text) => {
    const s = show(async () => result)
    type('Nickname', 'Other')
    await save()
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.getByLabelText('Nickname')).toHaveValue('Other')
    expect(s.reload).not.toHaveBeenCalled()
  })

  it('a lost connection is explained too', async () => {
    show(() => Promise.reject(new Error('offline')))
    await save()
    expect(screen.getByText(/still here; please try again/)).toBeInTheDocument()
  })

  it('after leaving, a late answer changes nothing', async () => {
    let finish: (r: ProfileSaved) => void = () => undefined
    const s = show(() => new Promise((r) => (finish = r)))
    await save()
    s.view.unmount()
    await act(async () => finish('saved'))
    expect(s.reload).not.toHaveBeenCalled()
  })

  it('warns about a goal only when you change it to something too fast', () => {
    show(async () => 'saved', { ...SAMPLE_PROFILE, goalPaceSecPerKm: 200 })
    expect(screen.queryByText(/faster than your fitness/)).not.toBeInTheDocument()
    type(/Goal pace/, '3:30')
    expect(screen.getByText(/faster than your fitness/)).toHaveTextContent('would be within reach')
    type(/Goal pace/, '9:00')
    expect(screen.queryByText(/faster than your fitness/)).not.toBeInTheDocument()
  })

  it('sends nothing while something is missing', async () => {
    const s = show(async () => 'saved')
    type('Nickname', 'x')
    type('Real name (optional)', 'A') // one letter: neither empty nor a name
    type(/Goal pace/, 'fast')
    for (const day of ['Tuesday', 'Thursday']) {
      fireEvent.click(screen.getByRole('checkbox', { name: day }))
    }
    await save()
    expect(screen.getByLabelText('Nickname')).toHaveFocus()
    expect(screen.getByText(/2 to 24 characters/)).toBeInTheDocument()
    expect(screen.getByText(/Pick at least 2 days/)).toBeInTheDocument()
    expect(s.updateProfile).not.toHaveBeenCalled()
  })
})

describe('profile draft', () => {
  const draft = draftFrom(SAMPLE_PROFILE, ACCOUNT)
  it('changing nothing changes nothing', () => {
    expect(applyDraft(SAMPLE_PROFILE, draft)).toEqual(SAMPLE_PROFILE)
    expect(validateProfile(draft, true)).toEqual({})
  })
  it('keeps a long-run day unless the run days change', () => {
    const odd = { ...SAMPLE_PROFILE, longRunDay: 'tue' as const }
    expect(applyDraft(odd, { ...draft, category: 'trail' })?.longRunDay).toBe('tue')
    expect(applyDraft(odd, { ...draft, runDays: ['mon', 'sun'] })?.longRunDay).toBe('sun')
  })
  it('asks people without a race category, and needs no names in the browser', () => {
    const guest = draftFrom({ ...SAMPLE_PROFILE, sex: 'unspecified' }, null)
    expect(validateProfile(guest, false)).toHaveProperty('sex')
    expect(validateProfile(guest, false)).not.toHaveProperty('nickname')
    expect(validateProfile(guest, true)).toHaveProperty('nickname')
  })
  it('the race category never changes the runner', () => {
    const men = applyDraft(SAMPLE_PROFILE, { ...draft, sex: 'men' })
    expect(men?.look).toEqual(SAMPLE_PROFILE.look)
  })
  it('needs a real name in an account', () => {
    expect(validateProfile({ ...draft, realName: ' x ' }, true)).toHaveProperty('realName')
    expect(validateProfile({ ...draft, realName: 'x'.repeat(81) }, true)).toHaveProperty('realName')
  })
  it('refuses under 18', () => {
    const birthYear = new Date().getFullYear() - 17
    expect(validateProfile({ ...draft, birthYear }, true)).toHaveProperty('birthYear')
  })
  it('judges the goal from the answers, or from the runs without answers', () => {
    const status = (p: Profile, runs = [sampleRun()]) =>
      draftToUpdate(p, draft, runs, '2026-11-30').runner.goal_status
    const unknown = { ...SAMPLE_PROFILE, baseline: { kind: 'unknown' as const } }
    expect(status({ ...SAMPLE_PROFILE, goalPaceSecPerKm: 500 })).toBe('realistic')
    expect(status({ ...SAMPLE_PROFILE, goalPaceSecPerKm: 200 })).toBe('over-ambitious')
    expect(status({ ...unknown, goalPaceSecPerKm: 200 })).toBe('over-ambitious')
    expect(status(unknown, [])).toBe('unchecked')
  })
  it('never touches the runner, distance or start date', () => {
    const sent = JSON.stringify(draftToUpdate(SAMPLE_PROFILE, draft, [], '2026-11-30'))
    expect(sent).not.toMatch(/avatar|runner"?:"|distance|class_chosen/)
  })
})

describe('navigation', () => {
  const open = (hash: string) => {
    localStorage.setItem(
      PROFILE_KEY,
      JSON.stringify({ version: PROFILE_VERSION, profile: SAMPLE_PROFILE }),
    )
    window.location.hash = hash
    render(<App />)
  }
  const heading = (name: string | RegExp) => screen.getByRole('heading', { level: 1, name })
  beforeEach(() => localStorage.clear())

  it('without a backend: Dashboard, Plan and Log, and Shop on phones; no Messages, Home or Coach', () => {
    open('#/plan')
    const menus = screen.getAllByRole('navigation', { name: 'Main' })
    expect(menus).toHaveLength(2)
    const names = menus.map((menu) =>
      within(menu)
        .getAllByRole('link')
        .map((l) => l.textContent),
    )
    expect(names).toEqual([
      ['Dashboard', 'Plan', 'Log'],
      ['Dashboard', 'Plan', 'Log', 'Shop'],
    ])
  })
  it('lands on the Dashboard, and marks only Dashboard as current', async () => {
    open('')
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    const current = screen.getAllByRole('link', { current: 'page' }).map((l) => l.textContent)
    expect([...new Set(current)]).toEqual(['Dashboard'])
  })
  it('the logo opens the Dashboard; Home opens from your runner and marks no tab', () => {
    open('#/plan')
    expect(screen.getByRole('link', { name: 'ShortPace home' })).toHaveAttribute('href', '#/')
    fireEvent.click(screen.getByRole('link', { name: /^Your runner/ }))
    expect(heading(/^Training for/)).toBeInTheDocument()
    for (const menu of screen.getAllByRole('navigation', { name: 'Main' })) {
      expect(within(menu).queryByRole('link', { current: 'page' })).not.toBeInTheDocument()
    }
  })
  it('the plan has its own address, and old dashboard links still work', async () => {
    open('#/plan')
    expect(heading('Your plan')).toBeInTheDocument()
    cleanup()
    open('#/dashboard')
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(window.location.hash).toBe('#/')
  })
  it('Messages is an honest empty state', () => {
    open('#/messages')
    expect(heading('Messages')).toBeInTheDocument()
    expect(screen.getByText(/once you have one/)).toBeInTheDocument()
  })
  it('logged out, Messages points to the login', () => {
    render(
      <AuthContext value={auth({ status: 'out', account: null })}>
        <MemoryRouter>
          <MessagesPage />
        </MemoryRouter>
      </AuthContext>,
    )
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
  })
  it('edits a browser profile too, without account fields', async () => {
    open('#/home')
    fireEvent.click(screen.getByRole('link', { name: 'Edit profile' }))
    expect(screen.queryByLabelText('Nickname')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: /Paths, hills/ }))
    await save()
    expect(screen.getByText('Saved.')).toBeInTheDocument()
    const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? '{}').profile
    expect(saved).toMatchObject({ category: 'trail', distanceClass: '10k' })
  })
})
