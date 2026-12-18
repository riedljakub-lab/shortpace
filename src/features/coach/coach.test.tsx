import type { SupabaseClient } from '@supabase/supabase-js'
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../../auth/authContext'
import { DEFAULT_LOOK } from '../../config/look'
import {
  createCoachDesk,
  type CoachDesk,
  type RunnerData,
  type TraineePlan,
} from '../../data/coachDesk'
import type { SessionTemplate } from '../../domain/template'
import type { InviteDesk } from '../../data/inviteDesk'
import type { Chat } from '../../data/chatDesk'
import { ChatContext } from '../../chat/chatContext'
import { DataContext } from '../../data/dataContext'
import type { DataSource } from '../../data/dataSource'
import { rowsToWeek } from '../../data/ledger'
import { addDays } from '../../domain/dates'
import type { WeekPlan } from '../../domain/plan'
import { EMPTY_WALLET } from '../../domain/wallet'
import { AppShell } from '../../layout/AppShell'
import { ProfileProvider } from '../../profile/ProfileProvider'
import { RunsProvider } from '../../runs/RunsProvider'
import { SAMPLE_PROFILE, sampleRun } from '../../test/fixtures'
import { WalletProvider } from '../../wallet/WalletProvider'
import { HomePage } from '../../pages/HomePage'
import { PlanPage } from '../plan/PlanPage'
import { CoachOnly } from './CoachOnly'
import { draftToSession, sessionDraft, validateSession, withTag } from './sessionDraft'
import { TraineePlanPage } from './TraineePlanPage'
import { TemplatesPage } from './TemplatesPage'
import { TraineesPage } from './TraineesPage'
import { CoachDashboardPage } from './CoachDashboardPage'
import { useLoad } from '../../data/useLoad'

/** This week's days, Monday first: the days that were are listed under the ones to come. */
const weekDays = () =>
  ['Earlier this week', /sessions$/].flatMap((name) => {
    const list = screen.queryByRole('list', { name })
    return list ? within(list).getAllByRole('listitem') : []
  })

const MONDAY = '2026-11-30'
const row = (i: number, over: object = {}) => ({
  date: addDays(MONDAY, i),
  kind: 'easy',
  title: `Day ${i}`,
  detail: '',
  target_km: null,
  target_min: 30,
  edited_by: null,
  ...over,
})
const week = (rows = [0, 1, 2, 3, 4, 5, 6].map((i) => row(i))): WeekPlan => ({
  ...rowsToWeek(MONDAY, rows, SAMPLE_PROFILE),
  id: 'w1',
})
const person = (id: string, nickname: string) => ({
  id,
  nickname,
  realName: `Real ${nickname}`,
  look: DEFAULT_LOOK,
})
const planOf = (nickname: string, weeks: WeekPlan[] = [week()]): TraineePlan => ({
  trainee: person(nickname, nickname),
  profile: SAMPLE_PROFILE,
  runs: [],
  weeks,
})
const makeDesk = (over: Partial<CoachDesk> = {}) => ({
  trainees: vi.fn(async () => [person('Anna', 'Anna'), person('Bob', 'Bob')]),
  overview: vi.fn(async (): Promise<RunnerData[]> => []),
  plan: vi.fn(async (id: string): Promise<TraineePlan | null> => planOf(id)),
  prepareWeek: vi.fn(async () => true),
  saveSession: vi.fn(async () => true),
  removeSession: vi.fn(async () => true),
  templates: vi.fn(async (): Promise<SessionTemplate[]> => []),
  saveTemplate: vi.fn(async () => true),
  removeTemplate: vi.fn(async () => true),
  ...over,
})

function open(...args: Parameters<typeof tree>) {
  return render(tree(...args))
}

function tree(
  path: string,
  desk: CoachDesk | null,
  opts: {
    isCoach?: boolean
    weeks?: WeekPlan[]
    invites?: InviteDesk
    loadWeeks?: () => Promise<WeekPlan[] | null>
  } = {},
) {
  const auth: AuthContextValue = {
    status: 'in',
    userId: 'c',
    account: { id: 'c', nickname: 'Cora', realName: 'Cora T', isCoach: opts.isCoach ?? true },
    retry: () => undefined,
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
  }
  const source: DataSource = {
    kind: 'account',
    profile: SAMPLE_PROFILE,
    runs: [],
    wallet: EMPTY_WALLET,
    weeks: opts.weeks ?? [],
    coach: desk,
    chat: null,
    invites: opts.invites ?? null,
    events: [],
    bank: {
      settle: async () => null,
      loadWeeks: opts.loadWeeks ?? (async () => null),
      buyRunner: async () => true,
      wearRunner: async () => true,
      switchDistance: async () => true,
      exportAll: async () => ({}),
      updateProfile: async () => 'saved',
    },
    lastSeenLevel: () => 1,
    setLastSeenLevel: () => undefined,
    saveProfile: async () => true,
    deleteProfile: () => undefined,
    addRuns: async () => true,
    deleteRun: async () => true,
    replaceAll: async () => true,
    saveWallet: () => true,
    badges: [],
    keepBadges: () => undefined,
    clearKept: () => undefined,
  }
  return (
    <AuthContext value={auth}>
      <DataContext value={{ source, reload: () => undefined }}>
        <ProfileProvider>
          <RunsProvider>
            <WalletProvider>
              <MemoryRouter initialEntries={[path]}>
                <Link to="/coach/plan/Bob">jump to Bob</Link>
                <Routes>
                  <Route element={<AppShell />}>
                    {/* The runner's start page is the Dashboard; the plan stands in here, without charts. */}
                    <Route index element={<PlanPage />} />
                    <Route path="home" element={<HomePage />} />
                    <Route path="coach" element={<CoachOnly />}>
                      <Route index element={<CoachDashboardPage />} />
                      <Route path="plan" element={<TraineesPage />} />
                      <Route path="plan/:traineeId" element={<TraineePlanPage />} />
                      <Route path="templates" element={<TemplatesPage />} />
                    </Route>
                  </Route>
                </Routes>
              </MemoryRouter>
            </WalletProvider>
          </RunsProvider>
        </ProfileProvider>
      </DataContext>
    </AuthContext>
  )
}
const click = (name: string | RegExp) =>
  act(async () => fireEvent.click(screen.getByRole('button', { name })))
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const day = (when: string) => screen.getByRole('button', { name: new RegExp(`^${when}:`) })
const pick = (when: string) => act(async () => fireEvent.click(day(when)))
const edit = async (when: string) => {
  await pick(when)
  await click(`Edit ${when}`)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 2, 12)) // Wednesday, day 2
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('the coach switch', () => {
  it('shows only to coaches, as the fifth tab in both menus', () => {
    const { unmount } = open('/', makeDesk(), { isCoach: false })
    expect(screen.queryByRole('link', { name: /switch to coach/ })).not.toBeInTheDocument()
    unmount()
    open('/', makeDesk())
    for (const menu of screen.getAllByRole('navigation', { name: 'Main' })) {
      const links = within(menu).getAllByRole('link')
      expect(links.map((l) => l.textContent)).toEqual([
        'Dashboard',
        'Plan',
        'Log',
        'Messages',
        'Coach',
      ])
      expect(links.at(-1)).toHaveAccessibleName('Coach, switch to coach mode')
    }
  })
  it('swaps the menu both ways', async () => {
    open('/', makeDesk())
    const [toCoach] = screen.getAllByRole('link', { name: /switch to coach/ })
    await act(async () => fireEvent.click(toCoach as HTMLElement))
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Your squad this week' }),
    ).toBeInTheDocument()
    for (const menu of screen.getAllByRole('navigation', { name: 'Main' })) {
      const links = within(menu).getAllByRole('link')
      expect(links.map((l) => l.textContent)).toEqual([
        'Dashboard',
        'Templates',
        'Squad',
        'Messages',
        'My stats',
      ])
      // Dashboard is the squad's too while no runner is chosen; only Squad is lit, and it
      // leads on to the plans. The page you're on is the Dashboard link's.
      const current = within(menu).getAllByRole('link', { current: 'page' })
      expect(current.map((l) => l.textContent)).toEqual(['Dashboard'])
      const squad = within(menu).getByRole('link', { name: 'Squad' })
      expect(squad.querySelector('[data-on]')).toHaveAttribute('data-on', 'true')
      expect(squad).toHaveAttribute('href', '/coach/plan')
      expect(squad).not.toHaveAttribute('aria-disabled')
    }
    // The logo leads to the squad, as in runner mode it leads to your dashboard.
    expect(screen.getByRole('link', { name: /^ShortPace home/ })).toHaveAttribute('href', '/coach')
    const [toRunner] = screen.getAllByRole('link', { name: /switch to runner/ })
    fireEvent.click(toRunner as HTMLElement)
    expect(screen.getByRole('heading', { level: 1, name: 'Your plan' })).toBeInTheDocument()
  })
  it.each([
    ['someone who is not a coach', makeDesk(), false],
    ['nobody logged in', null, true],
  ])('a typed address sends %s to the plan', (_who, desk, isCoach) => {
    open('/coach/plan/Anna', desk, { isCoach })
    expect(screen.getByRole('heading', { level: 1, name: 'Your plan' })).toBeInTheDocument()
    expect(screen.queryByText('Anna')).not.toBeInTheDocument()
    if (desk) expect(desk.plan).not.toHaveBeenCalled()
  })
})

describe('working on one runner', () => {
  const tabs = () =>
    screen.getAllByRole('navigation', { name: 'Main' }).map((menu) =>
      within(menu)
        .getAllByRole('link')
        .map((l) => l.getAttribute('href')),
    )
  const ANNA = ['/coach/runner/Anna', '/coach/plan/Anna', '/coach', '/coach/messages', '/']
  /** The two icons in the app bar: the sections you're not on. */
  const icons = () =>
    screen
      .getAllByRole('link', { name: /^Go to / })
      .map((l) => [l.getAttribute('aria-label'), l.getAttribute('href')])

  beforeEach(() => window.sessionStorage.clear())

  it('points every tab at that runner, with the two other sections in the bar', async () => {
    open('/coach/plan/Anna', makeDesk())
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    expect(tabs()).toEqual([ANNA, ANNA])
    expect(icons()).toEqual([
      ['Go to dashboard', '/coach/runner/Anna'],
      ['Go to messages', '/coach/messages'],
    ])
    expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument()
  })
  it('names the squad when no runner is chosen', async () => {
    open('/coach/plan', makeDesk())
    expect(await screen.findByTitle('Squad')).toHaveTextContent('Coach | Squad')
    expect(icons()).toEqual([
      ['Go to dashboard', '/coach'],
      ['Go to templates', '/coach/templates'],
      ['Go to messages', '/coach/messages'],
    ])
  })
  it('keeps the template library one tap away, and lets go of the runner there', async () => {
    window.sessionStorage.setItem('shortpace:coachRunner', 'Anna')
    open('/coach/templates', makeDesk())
    expect(await screen.findByRole('heading', { level: 1, name: 'Templates' })).toBeInTheDocument()
    expect(await screen.findByTitle('Squad')).toHaveTextContent('Coach | Squad')
    expect(icons()).toEqual([
      ['Go to dashboard', '/coach'],
      ['Go to messages', '/coach/messages'],
    ])
    for (const menu of screen.getAllByRole('navigation', { name: 'Main' })) {
      expect(within(menu).getByRole('link', { name: 'Templates' })).toHaveAttribute(
        'aria-current',
        'page',
      )
    }
  })
  it('names the runner, and the logo opens their dashboard', async () => {
    open('/coach/plan/Anna', makeDesk())
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    const name = screen.getByTitle('Anna’s dashboard')
    expect(name).toHaveTextContent('Coach | Anna')
    expect(name).toHaveAttribute('href', '/coach/runner/Anna')
    // Squad lets go of the runner.
    expect(screen.getAllByRole('link', { name: 'Squad' })[0]).toHaveAttribute('href', '/coach')
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })
  it('shrinks the logo once you scroll, and back at the top', async () => {
    open('/coach/plan/Anna', makeDesk())
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    const name = screen.getByText('ShortPace')
    const scrollTo = (y: number) => {
      vi.stubGlobal('scrollY', y)
      fireEvent.scroll(window)
    }
    expect(name).not.toHaveClass('max-lg:h-0')
    scrollTo(60)
    expect(name).toHaveClass('max-lg:h-0')
    scrollTo(15) // the lower bar moves the page a little: no flicker
    expect(name).toHaveClass('max-lg:h-0')
    scrollTo(0)
    expect(name).not.toHaveClass('max-lg:h-0')
    vi.unstubAllGlobals()
  })
  it('keeps the runner on pages that belong to nobody', async () => {
    window.sessionStorage.setItem('shortpace:coachRunner', 'Anna')
    open('/coach/plan/Anna', makeDesk())
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    expect(window.sessionStorage.getItem('shortpace:coachRunner')).toBe('Anna')
  })
})

describe('whose plan (the Plan tab)', () => {
  const squad = () =>
    makeDesk({
      overview: vi.fn(async (): Promise<RunnerData[]> => [
        { ...planOf('Anna'), coachedSince: '2026-01-01', today: '2026-12-02' },
        {
          ...planOf('Bob'),
          profile: { ...SAMPLE_PROFILE, distanceClass: 'marathon' },
          coachedSince: '2026-01-01',
          today: '2026-12-02',
        },
      ]),
    })
  const cards = () =>
    within(screen.getByRole('list', { name: 'Your trainees' })).getAllByRole('link')
  it('shows each goal and how much of the plan was kept, linking to the dashboard', async () => {
    open('/coach/plan', squad())
    await screen.findByRole('list', { name: 'Your trainees' })
    const anna = screen.getByRole('link', { name: 'Anna, open dashboard' })
    expect(anna).toHaveAttribute('href', '/coach/runner/Anna')
    expect(anna).toHaveTextContent('Goal')
    expect(anna).toHaveTextContent('Plan kept · 4 weeks')
    expect(anna).toHaveTextContent(/\d+ %/)
  })
  it('lights the Squad button until a runner is chosen, but the page is Plan', async () => {
    const { unmount } = open('/coach/plan', squad())
    await screen.findByRole('list', { name: 'Your trainees' })
    const lit = () =>
      screen
        .getAllByRole('link', { name: 'Squad' })
        .map((l) => l.querySelector('[data-on]')?.getAttribute('data-on'))
    expect(new Set(lit())).toEqual(new Set(['true']))
    for (const l of screen.getAllByRole('link', { name: 'Squad' })) {
      expect(l).not.toHaveAttribute('aria-current', 'page')
      expect(l).toHaveAttribute('aria-disabled', 'true') // already there
    }
    unmount()
    open('/coach/plan/Anna', squad())
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    expect(new Set(lit())).toEqual(new Set(['false']))
  })
  it('filters by goal', async () => {
    open('/coach/plan', squad())
    await screen.findByRole('list', { name: 'Your trainees' })
    expect(cards()).toHaveLength(2)
    const goals = screen.getByRole('group', { name: 'Goal' })
    expect(within(goals).getByRole('button', { name: 'Marathon, 1 runner' })).toBeInTheDocument()
    fireEvent.click(within(goals).getByRole('button', { name: 'Marathon, 1 runner' }))
    expect(cards().map((c) => c.getAttribute('href'))).toEqual(['/coach/runner/Bob'])
    fireEvent.click(within(goals).getByRole('button', { name: 'All goals, 2 runners' }))
    expect(cards()).toHaveLength(2)
  })
  it('finds a runner by typing; letters only for a big squad, and only the ones in use', async () => {
    const people = (names: string[]) =>
      makeDesk({
        overview: vi.fn(async (): Promise<RunnerData[]> =>
          names.map((n) => ({
            ...planOf(n),
            coachedSince: '2026-01-01',
            today: '2026-12-02',
          })),
        ),
      })
    const names = () => cards().map((c) => c.getAttribute('href')?.split('/').at(-1))
    const { unmount } = open('/coach/plan', people(['Zeno', 'Zuzana', 'Anna']))
    const search = await screen.findByRole('searchbox', { name: 'Find a runner' })
    fireEvent.change(search, { target: { value: 'z' } })
    expect(names()).toEqual(['Zeno', 'Zuzana'])
    fireEvent.change(search, { target: { value: 'ze' } })
    expect(names()).toEqual(['Zeno'])
    fireEvent.change(search, { target: { value: 'x' } })
    expect(screen.getByText('No runner found.')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'First letter' })).not.toBeInTheDocument()
    unmount()

    open('/coach/plan', people(['Zeno', ...Array.from({ length: 19 }, (_, i) => `Anna${i}`)]))
    const letters = within(await screen.findByRole('group', { name: 'First letter' }))
    expect(letters.getAllByRole('button').map((b) => b.textContent)).toEqual(['A', 'Z'])
    fireEvent.click(letters.getByRole('button', { name: 'Z' }))
    expect(names()).toEqual(['Zeno'])
    fireEvent.click(letters.getByRole('button', { name: 'Z' }))
    expect(names()).toHaveLength(20)
  })
  it('starts with who kept the least of the plan; off, it goes by name', async () => {
    const ranAll = [0, 1].map((i) => sampleRun({ id: `r${i}`, date: addDays(MONDAY, i) }))
    const base = { coachedSince: '2026-01-01', today: '2026-12-02' }
    const overview = vi.fn(async (): Promise<RunnerData[]> => [
      { ...planOf('Anna'), ...base, runs: ranAll },
      { ...planOf('Bob'), ...base },
      // Coached since today: nothing to keep yet.
      { ...planOf('Cyril'), ...base, coachedSince: '2026-12-02' },
    ])
    open('/coach/plan', makeDesk({ overview }))
    await screen.findByRole('list', { name: 'Your trainees' })
    const names = () => cards().map((c) => c.getAttribute('href')?.split('/').at(-1))
    const sort = screen.getByRole('button', { name: 'Sort by needs attention' })
    expect(sort).toHaveAttribute('aria-pressed', 'true')
    expect(names()).toEqual(['Bob', 'Anna', 'Cyril'])
    fireEvent.click(sort)
    expect(names()).toEqual(['Anna', 'Bob', 'Cyril'])
  })
  it('says so when there are none', async () => {
    open('/coach/plan', makeDesk())
    expect(await screen.findByText('No trainees yet')).toBeInTheDocument()
  })
  it('explains an unreachable server and tries again', async () => {
    const overview = squad().overview as ReturnType<typeof vi.fn<() => Promise<RunnerData[]>>>
    overview.mockRejectedValueOnce(new Error('down'))
    open('/coach/plan', makeDesk({ overview }))
    expect(await screen.findByRole('alert')).toHaveTextContent('can’t reach the server')
    await click('Try again')
    expect(await screen.findByRole('list', { name: 'Your trainees' })).toHaveTextContent('Anna')
  })
})

describe('the trainee’s plan', () => {
  it('lists the next races under the calendar, and nothing without a race', async () => {
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) =>
      row(i, i === 5 ? { kind: 'quality', focus: 'race', title: 'City 10K' } : {}),
    )
    const { unmount } = open(
      '/coach/plan/Anna',
      makeDesk({ plan: vi.fn(async () => planOf('Anna', [week(days)])) }),
    )
    const races = await screen.findByRole('region', { name: 'Next race' })
    expect(within(races).getByRole('listitem')).toHaveTextContent('Sat 5 DecCity 10K')
    unmount()
    open('/coach/plan/Anna', makeDesk())
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    expect(screen.queryByRole('region', { name: /^Next race/ })).not.toBeInTheDocument()
  })
  it('is titled with the runner, never "Your plan"; past days cannot be edited', async () => {
    open('/coach/plan/Anna', makeDesk())
    expect(await screen.findByRole('heading', { level: 1, name: 'Anna' })).toBeInTheDocument()
    expect(screen.queryByText('Your plan')).not.toBeInTheDocument()
    // Today is open to begin with.
    expect(screen.getByRole('button', { name: 'Edit Wed 2 Dec' })).toBeInTheDocument()
    await pick('Tue 1 Dec')
    const tue = screen.getByRole('article', { name: 'Tue 1 Dec' })
    expect(tue).toHaveTextContent('Missed')
    expect(within(tue).queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument()
  })
  it('lists the day picked and every day after it to the end of the month', async () => {
    open('/coach/plan/Anna', makeDesk())
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    await pick('Mon 28 Dec')
    const names = (region: string) =>
      within(screen.getByRole('region', { name: region }))
        .getAllByRole('article')
        .map((a) => a.getAttribute('aria-label'))
    expect(names('The day you picked')).toEqual(['Mon 28 Dec', 'Tue 29 Dec', 'Wed 30 Dec'])
    expect(names('Later this month')).toEqual(['Thu 31 Dec'])
    await click('Next month: January 2027')
    expect(screen.getByRole('heading', { level: 2, name: 'January 2027' })).toBeInTheDocument()
  })
  it('colours the month by what was done, missed and planned', async () => {
    const withRun = {
      ...planOf('Anna'),
      runs: [sampleRun({ id: 'r', date: '2026-11-30', distanceKm: 5, durationSec: 1800 })],
    }
    open('/coach/plan/Anna', makeDesk({ plan: vi.fn(async () => withRun) }))
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    expect(day('Mon 30 Nov')).toHaveAccessibleName('Mon 30 Nov: Day 0, done')
    expect(day('Tue 1 Dec')).toHaveAccessibleName('Tue 1 Dec: Day 1, missed')
    expect(day('Thu 3 Dec')).toHaveAccessibleName('Thu 3 Dec: Day 3, planned')
    await pick('Mon 30 Nov')
    expect(screen.getByText('Logged:').closest('p')).toHaveTextContent('5 km · 30:00')
  })
  it('saves a session and reads the plan again', async () => {
    const desk = makeDesk()
    open('/coach/plan/Anna', desk)
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    await edit('Thu 3 Dec')
    expect(screen.getByRole('radio', { name: 'Zone 2' })).toHaveFocus()
    fireEvent.click(screen.getByRole('radio', { name: 'Hills' }))
    type('Title', ' Hills ')
    type('Distance (km)', '8,5')
    await click('Save')
    expect(desk.saveSession).toHaveBeenCalledWith('w1', '2026-12-03', {
      kind: 'quality',
      title: 'Hills',
      detail: '',
      targetKm: 8.5,
      targetMin: 30,
      focus: 'hills',
    })
    expect(screen.getByText('Saved Thu 3 Dec.')).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Zone 2' })).not.toBeInTheDocument()
    expect(desk.plan).toHaveBeenCalledTimes(2)
  })
  it('writes a note only on request, and nudges km and minutes', async () => {
    const desk = makeDesk()
    open('/coach/plan/Anna', desk)
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    await edit('Thu 3 Dec')
    fireEvent.click(screen.getByRole('radio', { name: 'Intervals' }))
    expect(screen.queryByLabelText('Note')).not.toBeInTheDocument()
    type('Distance (km)', '8')
    await click('More distance')
    await click('More time')
    await click('Save with note')
    expect(screen.getByLabelText('Note')).toHaveFocus()
    type('Note', '6x')
    await click('Save with note')
    expect(screen.getByText(/^Write at least 5 letters/)).toBeInTheDocument()
    expect(desk.saveSession).not.toHaveBeenCalled()
    type('Note', '6 × 400 m')
    await click('Save with note')
    expect(desk.saveSession).toHaveBeenCalledWith(
      'w1',
      '2026-12-03',
      expect.objectContaining({ detail: '6 × 400 m', targetKm: 8.1, targetMin: 35 }),
    )
  })
  it('strength has no distance or time, like rest', async () => {
    const desk = makeDesk()
    open('/coach/plan/Anna', desk)
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    await edit('Thu 3 Dec')
    fireEvent.click(screen.getByRole('radio', { name: 'Strength' }))
    expect(screen.queryByLabelText('Distance (km)')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Time (min)')).not.toBeInTheDocument()
    await click('Save')
    const saved = vi.mocked(desk.saveSession).mock.calls[0]?.[2]
    expect(saved).toMatchObject({ kind: 'strength', title: 'Strength' })
    expect(saved).not.toHaveProperty('targetMin')
  })
  it('plans a race, which the runner logs as a race', async () => {
    const desk = makeDesk()
    open('/coach/plan/Anna', desk)
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    await edit('Thu 3 Dec')
    fireEvent.click(screen.getByRole('radio', { name: 'Race' }))
    expect(screen.getByLabelText('Title')).toHaveValue('Race')
    await click('Save')
    expect(desk.saveSession).toHaveBeenCalledWith(
      'w1',
      '2026-12-03',
      expect.objectContaining({ kind: 'quality', title: 'Race', focus: 'race' }),
    )
  })
  it.each([
    ['refused', async () => false],
    ['cut off', () => Promise.reject(new Error('offline'))],
  ])('a %s save keeps what the coach wrote', async (_how, saveSession) => {
    const desk = makeDesk({ saveSession })
    open('/coach/plan/Anna', desk)
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    await edit('Thu 3 Dec')
    type('Title', 'My words')
    await click('Save')
    expect(screen.getByText(/Your entry is still here/)).toBeInTheDocument()
    expect(screen.getByLabelText('Title')).toHaveValue('My words')
    expect(desk.plan).toHaveBeenCalledTimes(1)
  })
  it('a double press saves once', async () => {
    const desk = makeDesk()
    open('/coach/plan/Anna', desk)
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    await edit('Thu 3 Dec')
    const form = screen.getByRole('form', { name: 'Edit Thu 3 Dec' })
    await act(async () => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    expect(desk.saveSession).toHaveBeenCalledTimes(1)
  })
  it('sends nothing invalid, and points at the mistake', async () => {
    const desk = makeDesk()
    open('/coach/plan/Anna', desk)
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    await edit('Thu 3 Dec')
    type('Time (min)', '0')
    await click('Save')
    expect(screen.getByLabelText('Time (min)')).toHaveFocus()
    expect(desk.saveSession).not.toHaveBeenCalled()
  })
  it('removing asks first', async () => {
    const desk = makeDesk()
    open('/coach/plan/Anna', desk)
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    await edit('Thu 3 Dec')
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await click('Remove')
    expect(desk.removeSession).not.toHaveBeenCalled()
    confirm.mockReturnValue(true)
    await click('Remove')
    expect(desk.removeSession).toHaveBeenCalledWith('w1', '2026-12-03')
  })
  it('adds a session to a free day', async () => {
    const days = [0, 1, 2, 4, 5, 6].map((i) => row(i))
    const desk = makeDesk({ plan: vi.fn(async (id: string) => planOf(id, [week(days)])) })
    open('/coach/plan/Anna', desk)
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    await pick('Thu 3 Dec')
    await click('Add a session on Thu 3 Dec')
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument()
    await click('Add session')
    expect(desk.saveSession).toHaveBeenCalledWith(
      'w1',
      '2026-12-03',
      expect.objectContaining({ kind: 'easy' }),
    )
  })
  it('plans a far day, storing the week on the first save', async () => {
    const stored = { ...week(), id: 'w9', startDate: '2027-02-08' }
    const weeks = [week()]
    const desk = makeDesk({ plan: vi.fn(async (id: string) => planOf(id, [...weeks])) })
    open('/coach/plan/Anna', desk)
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    await click('Next month')
    await click('Next month')
    await pick('Wed 10 Feb')
    await click(/^(Edit|Add a session on) Wed 10 Feb$/)
    expect(desk.prepareWeek).not.toHaveBeenCalled()
    weeks.push(stored)
    await click(screen.queryByRole('button', { name: 'Add session' }) ? 'Add session' : 'Save')
    expect(desk.prepareWeek).toHaveBeenCalledWith(
      'Anna',
      expect.objectContaining({ startDate: '2027-02-08' }),
    )
    expect(desk.saveSession).toHaveBeenCalledWith('w9', '2027-02-10', expect.anything())
  })
  it('says when storing a new week fails, and keeps the editor open', async () => {
    const desk = makeDesk({ prepareWeek: async () => false })
    open('/coach/plan/Anna', desk)
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    await click('Next month')
    await pick('Wed 13 Jan')
    await click(/^(Edit|Add a session on) Wed 13 Jan$/)
    await click(screen.queryByRole('button', { name: 'Add session' }) ? 'Add session' : 'Save')
    expect(screen.getByText(/Your entry is still here/)).toBeInTheDocument()
    expect(desk.saveSession).not.toHaveBeenCalled()
  })
  it('leafs from the stored history to a year of months ahead', async () => {
    open('/coach/plan/Anna', makeDesk())
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    for (let i = 0; i < 3; i++) await click('Previous month') // 12 weeks back is in September
    expect(screen.getByRole('button', { name: 'Previous month' })).toBeDisabled()
    for (let i = 0; i < 14; i++) await click('Next month')
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled()
    expect(screen.getByRole('heading', { level: 2, name: 'November 2027' })).toBeInTheDocument()
  })
  it('an ended coaching shows nothing of the runner', async () => {
    open('/coach/plan/Anna', makeDesk({ plan: vi.fn(async () => null) }))
    expect(await screen.findByText('Not your trainee')).toBeInTheDocument()
  })
  it('an open editor never moves on to the next trainee', async () => {
    const desk = makeDesk()
    open('/coach/plan/Anna', desk)
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    await edit('Thu 3 Dec')
    type('Title', 'Only for Anna')
    await act(async () => fireEvent.click(screen.getByText('jump to Bob')))
    await screen.findByRole('heading', { level: 1, name: 'Bob' })
    expect(screen.queryByLabelText('Title')).not.toBeInTheDocument()
  })
  it('the Messages icon opens the active chat with exactly this runner', async () => {
    const c = (id: string, otherId: string, active = true, iAmCoach = true): Chat => ({
      id,
      otherId,
      active,
      iAmCoach,
      otherName: otherId,
      lastBody: null,
      lastVoice: false,
      lastMine: false,
      lastAt: null,
      unread: 0,
    })
    const chats = [
      c('1', 'Bob'),
      c('2', 'Anna', false),
      c('3', 'Anna', true, false),
      c('4', 'Anna'),
    ]
    render(
      <ChatContext
        value={{ chats, failed: false, version: 0, refresh: async () => undefined, desk: null }}
      >
        {tree('/coach/plan/Anna', makeDesk())}
      </ChatContext>,
    )
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    expect(screen.getByRole('link', { name: 'Go to messages' })).toHaveAttribute(
      'href',
      '/coach/messages/4',
    )
  })
  it('marks only Plan in the menu', async () => {
    open('/coach/plan/Anna', makeDesk())
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    for (const menu of screen.getAllByRole('navigation', { name: 'Main' })) {
      const current = within(menu).getAllByRole('link', { current: 'page' })
      expect(current.map((l) => l.textContent)).toEqual(['Plan'])
    }
  })
  describe('ending', () => {
    const invites = (over: Partial<InviteDesk> = {}) =>
      ({
        open: async () => [],
        coachingWith: vi.fn(async () => 'k1'),
        end: vi.fn(async () => true),
        ...over,
      }) as unknown as InviteDesk
    const end = async (desk: InviteDesk, yes = true) => {
      vi.spyOn(window, 'confirm').mockReturnValue(yes)
      open('/coach/plan/Anna', makeDesk(), { invites: desk })
      await screen.findByRole('heading', { level: 1, name: 'Anna' })
      await click('End coaching')
    }
    it('asks first', async () => {
      const desk = invites()
      await end(desk, false)
      expect(desk.end).not.toHaveBeenCalled()
      expect(vi.mocked(window.confirm).mock.calls[0]?.[0]).toMatch(/Anna.*You lose access/s)
    })
    it('ends this runner’s coaching and goes back to the list', async () => {
      const desk = invites()
      await end(desk)
      expect(desk.coachingWith).toHaveBeenCalledWith('Anna')
      expect(desk.end).toHaveBeenCalledWith('k1')
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Your squad this week' }),
      ).toBeInTheDocument()
    })
    it('is fine when the runner was faster', async () => {
      const desk = invites({ coachingWith: async () => null })
      await end(desk)
      expect(desk.end).not.toHaveBeenCalled()
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Your squad this week' }),
      ).toBeInTheDocument()
    })
    it.each([
      ['ending is refused', invites({ end: async () => false })],
      ['the connection is cut', invites({ end: () => Promise.reject(new Error('x')) })],
      ['we cannot ask', invites({ coachingWith: () => Promise.reject(new Error('x')) })],
    ])('when %s, it says nothing changed', async (_what, desk) => {
      await end(desk)
      expect(screen.getByText(/Nothing changed/)).toBeInTheDocument()
    })
    it('inviting is on the Dashboard, not on the Plan tab', async () => {
      const { unmount } = open('/coach', makeDesk(), { invites: invites() })
      expect(await screen.findByRole('heading', { name: 'Invite a runner' })).toBeInTheDocument()
      unmount()
      open('/coach/plan', makeDesk(), { invites: invites() })
      await screen.findByText('No trainees yet')
      expect(screen.queryByRole('heading', { name: 'Invite a runner' })).not.toBeInTheDocument()
    })
  })
  it('switching trainee ignores the late answer', async () => {
    let late: (p: TraineePlan) => void = () => undefined
    const desk = makeDesk({
      plan: vi.fn((id: string) =>
        id === 'Anna' ? new Promise<TraineePlan>((r) => (late = r)) : Promise.resolve(planOf(id)),
      ),
    })
    open('/coach/plan/Anna', desk)
    await act(async () => fireEvent.click(screen.getByText('jump to Bob')))
    await screen.findByRole('heading', { level: 1, name: 'Bob' })
    await act(async () => late(planOf('Anna')))
    expect(screen.getByRole('heading', { level: 1, name: 'Bob' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'Anna' })).not.toBeInTheDocument()
  })
})

describe('the runner’s side', () => {
  const edited = week(
    [0, 1, 2, 3, 4, 5, 6].map((i) =>
      row(
        i,
        i === 3 ? { title: 'Coach idea', target_km: 40, target_min: null, edited_by: 'c' } : {},
      ),
    ),
  )
  it('marks coach edits, and does not warn about them', () => {
    open('/', null, { weeks: [edited] })
    expect(screen.getAllByRole('img', { name: 'From your coach' })).toHaveLength(1)
    const day = screen.getByText('Coach idea').closest('li') as HTMLElement
    expect(day).toHaveTextContent('40 km')
    expect(day).not.toHaveTextContent(/jump|longer than/i)
  })
  it('each planned run up to today asks: did it, or adjust it with your coach', () => {
    const chats: Chat[] = [
      {
        id: '9',
        iAmCoach: false,
        active: true,
        otherId: 'c',
        otherName: 'Cora',
        lastBody: null,
        lastVoice: false,
        lastMine: false,
        lastAt: null,
        unread: 0,
      },
    ]
    render(
      <ChatContext
        value={{ chats, failed: false, version: 0, refresh: async () => undefined, desk: null }}
      >
        {tree('/', null, { weeks: [edited] })}
      </ChatContext>,
    )
    const days = weekDays()
    const didIt = days.map((d) => within(d).queryByRole('link', { name: /^Did it/ }))
    // Mon to Wed (today) are to do; Thursday on is not yet.
    expect(didIt.map(Boolean)).toEqual([true, true, true, false, false, false, false])
    expect(didIt[2]?.getAttribute('href')).toMatch(/^\/log\?date=2026-12-02&type=easy&/)
    const adjust = within(days[2] as HTMLElement).getByRole('link', { name: /^Adjust/ })
    expect(adjust).toHaveAttribute(
      'href',
      `/messages/9?${new URLSearchParams({ draft: 'About Wed 2 Dec, Day 2 30 min: ' })}`,
    )
  })
  it('without a coach there is only "Did it"', () => {
    open('/', null, { weeks: [edited] })
    expect(screen.getAllByRole('link', { name: /^Did it/ })).toHaveLength(3)
    expect(screen.queryByRole('link', { name: /^Adjust/ })).not.toBeInTheDocument()
  })
  it('still warns about the same distance nobody edited', () => {
    const plain = week(
      [0, 1, 2, 3, 4, 5, 6].map((i) =>
        row(i, i === 3 ? { title: 'Coach idea', target_km: 40 } : {}),
      ),
    )
    open('/', null, { weeks: [plain] })
    const day = screen.getByText('Coach idea').closest('li') as HTMLElement
    expect(day).toHaveTextContent(/jump|longer than/i)
  })
  it('sees a future week the coach prepared', async () => {
    const next = { ...edited, startDate: '2026-12-07', id: 'w2' }
    open('/', null, { weeks: [edited, next] })
    await click('Next week')
    expect(screen.getByText('Coach idea')).toBeInTheDocument()
    expect(screen.queryByText(/preview/)).not.toBeInTheDocument()
  })
  it.each(['/', '/home'])('%s picks up a change when you come back to the tab', async (path) => {
    vi.setSystemTime(new Date(2026, 11, 3, 12))
    const loadWeeks = vi.fn(async (): Promise<WeekPlan[] | null> => null)
    open(path, null, { weeks: [week()], loadWeeks })
    await act(async () => undefined)
    expect(screen.queryByText(/Coach idea/)).not.toBeInTheDocument()
    loadWeeks.mockResolvedValue([edited])
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')))
    // Plan shows today's session twice (hero and list); Home once.
    expect(screen.getAllByText(/Coach idea/).length).toBeGreaterThan(0)
  })
})

describe('session draft', () => {
  const s = { kind: 'easy' as const, title: 'Easy run', detail: 'x', hard: false, targetMin: 30 }
  it('changing nothing changes nothing', () => {
    expect(draftToSession(sessionDraft(s))).toEqual({
      kind: 'easy',
      title: 'Easy run',
      detail: 'x',
      targetMin: 30,
    })
  })
  it('a new type brings its words, but never overwrites the coach’s', () => {
    const d = sessionDraft(s)
    expect(withTag(d, 'long', d).title).toBe('Long run')
    expect(withTag({ ...d, title: 'Mine' }, 'long', d).title).toBe('Mine')
    expect(withTag({ ...d, km: '8' }, 'rest', d)).toMatchObject({ km: '', min: '' })
  })
  it('knows the limits', () => {
    const errors = (over: object) => Object.keys(validateSession({ ...sessionDraft(s), ...over }))
    expect(errors({})).toEqual([])
    expect(errors({ title: ' ' })).toEqual(['title'])
    expect(errors({ title: 'x'.repeat(81) })).toEqual(['title'])
    expect(errors({ detail: 'x'.repeat(1001) })).toEqual(['detail'])
    for (const km of ['0', '0.001', '301', 'far']) expect(errors({ km }), km).toEqual(['km'])
    for (const min of ['0', '1.5', '1441', 'x']) expect(errors({ min }), min).toEqual(['min'])
  })
})

describe('the coach desk', () => {
  function db(rows: Record<string, object[]>, fail = false) {
    const asked: [string, string, string, unknown][] = []
    const rpc = vi.fn(
      async (name: string, args: object) => (void name, void args, { error: fail ? {} : null }),
    )
    const from = (table: string) => {
      let data = (rows[table] ?? []) as Record<string, unknown>[]
      let single = false
      const q = {
        select: () => q,
        order: () => q,
        gte: () => q,
        range: () => q,
        maybeSingle: () => ((single = true), q),
        eq: (col: string, v: unknown) => {
          asked.push([table, 'eq', col, v])
          data = data.filter((r) => r[col] === v)
          return q
        },
        in: (col: string, v: unknown[]) => {
          asked.push([table, 'in', col, v])
          data = data.filter((r) => v.includes(r[col]))
          return q
        },
        then: (ok: (r: unknown) => unknown) =>
          Promise.resolve(
            fail
              ? { data: null, error: { message: 'x' } }
              : { data: single ? (data[0] ?? null) : data, error: null },
          ).then(ok),
      }
      return q
    }
    return { client: { from, rpc } as unknown as SupabaseClient, rpc, asked }
  }
  const coaching = [
    { coach_id: 'c', trainee_id: 'a', status: 'active' },
    { coach_id: 'c', trainee_id: 'b', status: 'active' },
    { coach_id: 'c', trainee_id: 'x', status: 'ended' },
    { coach_id: 'me-as-trainee', trainee_id: 'c', status: 'active' },
  ]
  const account = ['a', 'b', 'c', 'x']
    .map((id) => ({ id, nickname: `N${id}`, real_name: 'R' }))
    .reverse()
  const avatar = [
    { account_id: 'a', runner: 'costume' },
    { account_id: 'b', runner: '??' },
  ]

  it('lists active trainees only, sorted, never the coach or the coach’s coach', async () => {
    const list = await createCoachDesk(db({ coaching, account, avatar }).client, 'c').trainees()
    expect(list.map((t) => t.id)).toEqual(['a', 'b'])
    expect(list[0]?.look).toEqual({ runner: 'costume' })
    expect(list[1]?.look).toEqual(DEFAULT_LOOK)
  })
  it('refuses a plan of someone who is not an active trainee, without asking for data', async () => {
    const d = db({ coaching, account, avatar })
    expect(await createCoachDesk(d.client, 'c').plan('x')).toBeNull()
    expect(new Set(d.asked.map(([t]) => t))).toEqual(new Set(['coaching']))
  })
  it('an unreachable server is an error, not an empty list', async () => {
    await expect(createCoachDesk(db({}, true).client, 'c').trainees()).rejects.toThrow()
  })
  it('sends edits to the database functions only, and reports refusals', async () => {
    const d = db({})
    const desk = createCoachDesk(d.client, 'c')
    expect(
      await desk.saveSession('w', '2026-12-03', { kind: 'rest', title: 'T', detail: '' }),
    ).toBe(true)
    expect(d.rpc).toHaveBeenLastCalledWith('coach_save_session', {
      p_week: 'w',
      p_date: '2026-12-03',
      p_kind: 'rest',
      p_title: 'T',
      p_detail: '',
      p_target_km: null,
      p_target_min: null,
      p_focus: null,
      p_hr_min: null,
      p_hr_max: null,
      p_up_m: null,
      p_today: '2026-12-02',
    })
    await desk.saveSession('w', '2026-12-03', {
      kind: 'quality',
      title: 'Hills',
      detail: '',
      targetKm: 7,
      targetMin: 45,
      focus: 'hills',
    })
    expect(d.rpc.mock.lastCall?.[1]).toMatchObject({ p_kind: 'quality', p_focus: 'hills' })
    await desk.removeSession('w', '2026-12-03')
    expect(d.rpc.mock.lastCall?.[0]).toBe('coach_remove_session')
    await desk.prepareWeek('a', week())
    expect(d.rpc.mock.lastCall?.[1]).toMatchObject({
      p_trainee: 'a',
      p_week: { week_start: MONDAY },
    })
    expect(await createCoachDesk(db({}, true).client, 'c').removeSession('w', 'd')).toBe(false)
  })
})

describe('useLoad', () => {
  it('drops a late answer and never shows the previous one under a new key', async () => {
    const answers: Record<string, (v: string) => void> = {}
    const load = (key: string) => new Promise<string>((r) => (answers[key] = r))
    const hook = renderHook(({ k }) => useLoad(k, () => load(k)), { initialProps: { k: 'a' } })
    await act(async () => answers.a?.('A'))
    expect(hook.result.current.data).toBe('A')
    hook.rerender({ k: 'b' })
    expect(hook.result.current.data).toBeUndefined()
    const lateB = answers.b
    hook.rerender({ k: 'c' })
    await act(async () => answers.c?.('C'))
    await act(async () => lateB?.('B'))
    expect(hook.result.current.data).toBe('C')
  })
})

describe('the template library', () => {
  const HILLS: SessionTemplate = {
    id: 't1',
    tag: 'hills',
    title: 'Hill repeats',
    detail: '8 × 60 s uphill, jog down',
    upM: 300,
  }

  it('starts empty and saves a first template with its targets', async () => {
    const desk = makeDesk()
    open('/coach/templates', desk)
    fireEvent.click(await screen.findByRole('button', { name: 'Write your first template' }))
    const form = screen.getByRole('form', { name: 'New template' })
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Easy 45' } })
    fireEvent.change(within(form).getByLabelText('Note for the runner'), {
      target: { value: 'Keep it chatty' },
    })
    fireEvent.click(within(form).getByRole('button', { name: /Add targets/ }))
    fireEvent.change(within(form).getByLabelText('Time (min)'), { target: { value: '45' } })
    fireEvent.change(within(form).getByLabelText('From'), {
      target: { value: '120' },
    })
    fireEvent.change(within(form).getByLabelText('To'), {
      target: { value: '140' },
    })
    await act(async () =>
      fireEvent.click(within(form).getByRole('button', { name: 'Add template' })),
    )
    expect(desk.saveTemplate).toHaveBeenCalledWith({
      tag: 'zone2',
      title: 'Easy 45',
      detail: 'Keep it chatty',
      targetMin: 45,
      hrMin: 120,
      hrMax: 140,
    })
    expect(desk.templates).toHaveBeenCalledTimes(2)
  })

  it('stops a heart-rate range that goes the wrong way', async () => {
    const desk = makeDesk()
    open('/coach/templates', desk)
    fireEvent.click(await screen.findByRole('button', { name: 'Write your first template' }))
    const form = screen.getByRole('form', { name: 'New template' })
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Steady' } })
    fireEvent.click(within(form).getByRole('button', { name: /Add targets/ }))
    fireEvent.change(within(form).getByLabelText('From'), {
      target: { value: '160' },
    })
    fireEvent.change(within(form).getByLabelText('To'), {
      target: { value: '140' },
    })
    fireEvent.click(within(form).getByRole('button', { name: 'Add template' }))
    expect(await within(form).findByText(/at least the bottom/)).toBeInTheDocument()
    expect(desk.saveTemplate).not.toHaveBeenCalled()
  })

  it('lists them by category, opens one to edit, and deletes it', async () => {
    const desk = makeDesk({ templates: vi.fn(async () => [HILLS]) })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    open('/coach/templates', desk)
    const list = await screen.findByRole('region', { name: 'Hills' })
    expect(within(list).getByText('300 m up')).toBeInTheDocument()
    fireEvent.click(within(list).getByRole('button', { name: 'Edit Hill repeats' }))
    const form = screen.getByRole('form', { name: 'Edit Hill repeats' })
    // It has a target, so the targets are open.
    expect(within(form).getByLabelText('Climb (m)')).toHaveValue('300')
    await act(async () => fireEvent.click(within(form).getByRole('button', { name: 'Delete' })))
    expect(desk.removeTemplate).toHaveBeenCalledWith('t1')
  })

  it('says so when the server cannot be reached', async () => {
    open(
      '/coach/templates',
      makeDesk({ templates: vi.fn(async () => Promise.reject(new Error('x'))) }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('can’t reach the server')
  })
})

describe('a template on a runner’s day', () => {
  const EASY: SessionTemplate = {
    id: 't2',
    tag: 'zone2',
    title: 'Easy 45',
    detail: 'Chat',
    targetMin: 45,
    hrMin: 120,
    hrMax: 140,
  }
  const openDay = async (desk: CoachDesk) => {
    open('/coach/plan/Anna', desk)
    await screen.findByRole('heading', { level: 1, name: 'Anna' })
    await edit('Thu 3 Dec')
    fireEvent.click(screen.getByRole('radio', { name: 'Zone 2' }))
  }

  it('copies the template in, even with a very short note, and saves it', async () => {
    const desk = makeDesk({ templates: vi.fn(async () => [EASY]) })
    await openDay(desk)
    await click(/Easy 45/)
    expect(screen.getByLabelText('Title')).toHaveValue('Easy 45')
    expect(screen.getByLabelText('Note')).toHaveValue('Chat')
    expect(screen.getByLabelText('From')).toHaveValue('120')
    await click('Save with note')
    expect(desk.saveSession).toHaveBeenCalledWith(
      'w1',
      '2026-12-03',
      expect.objectContaining({ title: 'Easy 45', detail: 'Chat', hrMin: 120, hrMax: 140 }),
    )
  })

  it('offers only the chosen label’s templates', async () => {
    await openDay(makeDesk({ templates: vi.fn(async () => [EASY]) }))
    expect(screen.getByRole('button', { name: /Easy 45/ })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Long' }))
    expect(screen.queryByRole('button', { name: /Easy 45/ })).not.toBeInTheDocument()
  })

  it('keeps what is written as a new template, without saving the day', async () => {
    const desk = makeDesk()
    await openDay(desk)
    type('Title', 'My easy one')
    await click('Keep as template')
    expect(desk.saveTemplate).toHaveBeenCalledWith(
      expect.objectContaining({ tag: 'zone2', title: 'My easy one', detail: '' }),
    )
    expect(screen.getByText('Added to your templates.')).toBeInTheDocument()
    expect(desk.saveSession).not.toHaveBeenCalled()
  })
})
