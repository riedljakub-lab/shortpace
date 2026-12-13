import type { SupabaseClient } from '@supabase/supabase-js'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_LOOK } from '../../config/look'
import { createCoachDesk, FRESH_MS, type RunnerData } from '../../data/coachDesk'
import { DataContext } from '../../data/dataContext'
import type { DataSource } from '../../data/dataSource'
import { SAMPLE_PROFILE, sampleRun } from '../../test/fixtures'
import { CoachDashboardPage, WEEKS_BACK } from './CoachDashboardPage'

const TODAY = '2026-12-02'
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 2, 12))
})
afterEach(() => vi.useRealTimers())

const runner = (nickname: string, over: Partial<RunnerData> = {}): RunnerData => ({
  trainee: {
    id: nickname,
    nickname,
    realName: `Real ${nickname}`,
    look: DEFAULT_LOOK,
  },
  profile: { ...SAMPLE_PROFILE, classChosenOn: '2026-06-01' },
  runs: [],
  weeks: [],
  coachedSince: TODAY, // nothing missed yet
  today: TODAY,
  ...over,
})
const run = (date: string, distanceKm: number, over = {}) =>
  sampleRun({ id: date, date, distanceKm, ...over })
const page = async (overview: () => Promise<RunnerData[]>) => {
  const invites = { open: async () => [] }
  const source = { coach: { overview }, invites } as unknown as DataSource
  render(
    <DataContext value={{ source, reload: () => undefined }}>
      <MemoryRouter>
        <CoachDashboardPage />
      </MemoryRouter>
    </DataContext>,
  )
  await act(async () => undefined)
}
const list = (name: string) => screen.getByRole('list', { name })
const cards = (name: string) => within(list(name)).getAllByRole('article')

describe('coach dashboard', () => {
  it('puts who needs attention first, with the reason in words', async () => {
    const jumpy = runner('Jumpy', { runs: [run('2026-11-20', 8), run('2026-11-30', 18)] })
    const tired = runner('Tired', {
      runs: [run('2026-12-01', 6, { effort: 9 }), run('2026-11-29', 6, { effort: 8 })],
    })
    const away = runner('Away', { coachedSince: '2026-06-01' })
    await page(async () => [runner('Anna'), away, jumpy, tired])
    const needy = cards('Needs attention')
    expect(needy.map((c) => c.getAttribute('aria-label'))).toEqual(['Away', 'Jumpy', 'Tired'])
    expect(needy[0]).toHaveTextContent('Missed 3')
    expect(needy[0]).toHaveTextContent('3 of 3 planned runs missing in the last 7 days.')
    expect(needy[1]).toHaveTextContent('Big jump')
    expect(needy[1]).toHaveTextContent(
      '18 km on Mon 30 Nov, 125% longer than the longest run in the 30 days before (8 km).',
    )
    expect(needy[2]).toHaveTextContent(
      '2 Zone 2 runs felt hard (Sun 29 Nov: 4/5, Tue 1 Dec: 5/5), no rest day since.',
    )
    const rest = cards('Everyone else')
    expect(rest).toHaveLength(1)
    expect(rest[0]).toHaveTextContent('On track')
    expect(rest[0]).toHaveTextContent('0 km this week · no runs yet')
  })
  it('gives each runner three ways in: stats, plan and chat', async () => {
    await page(async () => [runner('Anna')])
    const card = within(cards('Your runners')[0] as HTMLElement)
    expect(card.getByRole('link', { name: 'Anna' })).toHaveAttribute('href', '/coach/runner/Anna')
    expect(card.getByRole('link', { name: 'Open plan of Anna' })).toHaveAttribute(
      'href',
      '/coach/plan/Anna',
    )
    expect(card.getByRole('link', { name: 'Message Anna' })).toHaveAttribute(
      'href',
      '/coach/messages',
    )
  })
  it('opens with the squad’s week, as in the design', async () => {
    const anna = runner('Anna', { runs: [run('2026-11-30', 7.5, { effort: 6 })] })
    const bob = runner('Bob', { runs: [run('2026-12-01', 12, { type: 'long' })] })
    await page(async () => [anna, bob])
    expect(
      screen.getByRole('heading', { level: 1, name: 'Your squad this week' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Week 49 · 30 Nov–6 Dec')).toBeInTheDocument()
    const stat = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement
    expect(stat('Runs done')).toHaveTextContent('2/6')
    expect(stat('On plan')).toHaveTextContent('%')
    expect(stat('Avg effort')).toHaveTextContent('/5')
    const hero = screen.getByRole('region', { name: 'Squad km this week' })
    expect(hero).toHaveTextContent('19.5')
    expect(hero).not.toHaveTextContent('Longest run')
    expect(screen.getByRole('region', { name: 'Consistency' })).toHaveTextContent(
      'Whole squad · last 12 weeks',
    )
    // Activities, not km: runs logged against runs planned.
    expect(within(hero).getAllByRole('img')[0]).toHaveAccessibleName(
      /^Squad runs per day, logged of planned: Mon 1 of \d+, Tue 1 of \d+, Wed 0 of \d+/,
    )
    expect(
      within(screen.getByRole('region', { name: 'Km by session' })).getByRole('img'),
    ).toHaveAccessibleName(/Mon 30 Nov 7.5 km, Tue 1 Dec 12 km/)
    // Hero, heatmap, km by session, then the runners.
    const order = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    const at = order.indexOf('Km by session')
    expect(at).toBeGreaterThan(order.indexOf('Consistency'))
    expect(at).toBeLessThan(order.findIndex((t) => /^(Needs attention|Your runners)/.test(t ?? '')))
  })
  it('leafs back through past weeks in the hero, while the cards stay on now', async () => {
    const anna = runner('Anna', { runs: [run('2026-11-24', 9), run('2026-11-30', 5)] })
    await page(async () => [anna])
    const hero = () => screen.getByRole('region', { name: 'Squad km this week' })
    expect(screen.getByRole('button', { name: 'Next week' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Your squad last week' })).toBeVisible()
    expect(hero()).toHaveTextContent('Week 48 · 23–29 Nov')
    expect(hero()).toHaveTextContent('9 km')
    expect(hero()).not.toHaveTextContent('Today')
    expect(cards('Your runners')[0]).toHaveTextContent('5 km this week')
    fireEvent.click(screen.getByRole('button', { name: 'Next week' }))
    expect(screen.getByRole('heading', { level: 1, name: 'Your squad this week' })).toBeVisible()
  })
  it('steps a week when the hero is dragged: right is earlier, left is later', async () => {
    await page(async () => [runner('Anna')])
    const hero = screen.getByRole('region', { name: 'Squad km this week' })
    const drag = (dx: number, dy = 0, on: Element = hero) => {
      const at = { pointerId: 1, isPrimary: true, button: 0 }
      fireEvent.pointerDown(on, { ...at, clientX: 200, clientY: 200 })
      fireEvent.pointerMove(on, { ...at, clientX: 200 + dx / 2, clientY: 200 + dy / 2 })
      fireEvent.pointerMove(on, { ...at, clientX: 200 + dx, clientY: 200 + dy })
      fireEvent.pointerUp(on, { ...at, clientX: 200 + dx, clientY: 200 + dy })
    }
    const title = () => screen.getByRole('heading', { level: 1 }).textContent
    drag(-90) // nothing after this week
    drag(40) // too short
    drag(70, 90) // a scroll
    drag(90, 0, screen.getByRole('button', { name: 'Previous week' })) // a button is a button
    expect(title()).toBe('Your squad this week')
    drag(90)
    expect(title()).toBe('Your squad last week')
    drag(90)
    expect(title()).toBe('Your squad 2 weeks ago')
    drag(-90)
    expect(title()).toBe('Your squad last week')
    for (let i = 0; i < 12; i++) drag(90)
    expect(title()).toBe(`Your squad ${WEEKS_BACK} weeks ago`)
  })
  it('says so when all is well or nobody is there', async () => {
    await page(async () => [runner('Anna')])
    expect(screen.getByText('Nobody needs your attention right now.')).toBeVisible()
    expect(screen.queryByText('Everyone else')).toBeNull()
    expect(screen.getByText(/Not medical advice/)).toBeVisible()
  })
  it('invites right here, with or without runners', async () => {
    await page(async () => [])
    expect(screen.getByText(/Create an invitation below/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Invite a runner' })).toBeInTheDocument()
    expect(screen.queryByText('Nobody needs your attention right now.')).toBeNull()
  })
  it('loading, then an error with retry', async () => {
    const overview = vi.fn<() => Promise<RunnerData[]>>().mockRejectedValueOnce(new Error('x'))
    overview.mockResolvedValue([runner('Anna')])
    await page(overview)
    expect(screen.getByRole('alert')).toBeVisible()
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Try again' })))
    expect(screen.getByRole('article', { name: 'Anna' })).toBeVisible()
    expect(screen.queryByRole('alert')).toBeNull()
  })
  it('shows loading, not an empty list, while waiting', async () => {
    await page(() => new Promise(() => undefined))
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    expect(screen.queryByText('Invite your first runner')).toBeNull()
  })
  it('reads again when the tab comes back, not when it goes away', async () => {
    const overview = vi.fn(async () => [runner('Anna')])
    await page(overview)
    const state = vi.spyOn(document, 'visibilityState', 'get')
    const change = () => act(async () => void document.dispatchEvent(new Event('visibilitychange')))
    state.mockReturnValue('hidden')
    await change()
    expect(overview).toHaveBeenCalledTimes(1)
    state.mockReturnValue('visible')
    overview.mockResolvedValue([])
    await change()
    expect(screen.queryByRole('article')).toBeNull()
    state.mockRestore()
  })
})

describe('reading the overview', () => {
  type Rec = Record<string, unknown>
  function db(tables: Record<string, Rec[]>, broken?: string) {
    const asked: string[] = []
    const from = (table: string) => {
      let data = tables[table] ?? []
      let range: [number, number] = [0, 999]
      let cols = ''
      const keep = (f: (r: Rec) => boolean) => ((data = data.filter(f)), q)
      const q = {
        select: (c: string) => ((cols = c), q),
        order: () => q,
        eq: (c: string, v: unknown) => keep((r) => r[c] === v),
        in: (c: string, v: unknown[]) => {
          asked.push(`${table}:${v.length}`)
          return keep((r) => v.includes(r[c]))
        },
        gte: (c: string, v: string) => keep((r) => String(r[c]) >= v),
        lte: (c: string, v: string) => keep((r) => String(r[c]) <= v),
        range: (a: number, b: number) => ((range = [a, b]), q),
        then: (ok: (r: unknown) => unknown) => {
          asked.push(`${table}(${cols})`)
          const error = broken === table ? { message: 'x' } : null
          const rows = data.slice(range[0], Math.min(range[1] + 1, range[0] + 1000))
          return Promise.resolve({ data: error ? null : rows, error }).then(ok)
        },
      }
      return q
    }
    return { client: { from } as unknown as SupabaseClient, asked }
  }
  const tables = (ids: string[], runs: Rec[] = [], weeks: Rec[] = []) => ({
    coaching: [
      ...ids.map((trainee_id) => ({
        coach_id: 'c',
        trainee_id,
        status: 'active',
        started_at: new Date(2026, 10, 25, 0, 30).toISOString(), // just after midnight, local
      })),
      { coach_id: 'c', trainee_id: 'gone', status: 'ended', started_at: '2026-01-01T00:00:00Z' },
    ],
    account: [...ids, 'gone'].map((id) => ({ id, nickname: `N${id}`, real_name: 'R' })),
    avatar: [],
    runner_profile: [...ids, 'gone'].map((account_id) => ({
      account_id,
      class_chosen_on: '2026-06-01',
      distance_class: '10k',
      category: 'universal',
      sex: 'women',
      birth_year: 1990,
      run_days: ['tue', 'thu', 'sat'],
      long_run_day: 'sat',
      longest_run_km: 0,
      can_run_30_min: null,
      ran_regularly_3_months: null,
      goal_pace_s: 330,
    })),
    run: runs,
    plan_week: weeks,
  })
  const runRow = (account_id: string, date: string, i = 0) => ({
    id: `${account_id}${date}${i}`,
    account_id,
    date,
    distance_km: 5,
    duration_s: 1800,
    type: 'easy',
    effort: 4,
    source: 'manual',
    created_at: `${date}T08:00:00Z`,
  })
  const overview = (t: Record<string, Rec[]>, broken?: string) =>
    createCoachDesk(db(t, broken).client, 'c').overview()

  it('active runners only, by nickname, each with their own runs, weeks and start', async () => {
    const weeks = ['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07'].map((week_start) => ({
      id: week_start,
      account_id: 'b',
      week_start,
      plan_session: [
        { date: week_start, kind: 'easy', title: '', detail: '', target_km: null, target_min: 30 },
      ],
    }))
    const runs = [runRow('b', '2026-12-01'), runRow('a', '2026-11-30'), runRow('gone', TODAY)]
    const data = await overview(tables(['b', 'a'], runs, weeks))
    expect(data.map((d) => d.trainee.nickname)).toEqual(['Na', 'Nb'])
    expect(data.map((d) => d.runs.map((r) => r.date))).toEqual([['2026-11-30'], ['2026-12-01']])
    expect(data[0]?.weeks).toEqual([])
    expect(data[1]?.weeks.map((w) => w.startDate)).toEqual([
      '2026-11-16',
      '2026-11-23',
      '2026-11-30',
    ])
    expect(data[1]?.weeks[0]?.days.map((d) => d.session.kind)).toEqual([
      'easy',
      'rest',
      'rest',
      'rest',
      'rest',
      'rest',
      'rest',
    ])
    expect(data[0]).toMatchObject({ coachedSince: '2026-11-25', today: TODAY })
  })
  it('reads 90 days, page by page, so "ran regularly" is right', async () => {
    const many = Array.from({ length: 2100 }, (_, i) => runRow('a', '2026-11-30', i))
    const edge = [runRow('a', '2026-09-03'), runRow('a', '2026-09-02')]
    const [a] = await overview(tables(['a'], [...many, ...edge]))
    expect(a?.runs).toHaveLength(2101)
    expect(a?.profile.ranRegularly3Months).toBe(true)
  })
  it('asks in groups of 50 people and never for notes or splits', async () => {
    const ids = Array.from({ length: 120 }, (_, i) => `p${i}`)
    const d = db(tables(ids))
    expect(await createCoachDesk(d.client, 'c').overview()).toHaveLength(120)
    expect(d.asked.filter((x) => x.startsWith('run:'))).toEqual(['run:50', 'run:50', 'run:20'])
    expect(d.asked.filter((x) => /notes|splits|run\(\*/.test(x))).toEqual([])
  })
  it('asks for everyone once, not once per screen part', async () => {
    const d = db(tables(['a', 'b']))
    await createCoachDesk(d.client, 'c').overview()
    const tablesAsked = d.asked.filter((x) => x.endsWith(':2'))
    expect(tablesAsked.sort()).toEqual([
      'account:2',
      'avatar:2',
      'plan_week:2',
      'run:2',
      'runner_profile:2',
    ])
  })
  it('within a minute it only asks who is in the squad, then everything again', async () => {
    const d = db(tables(['a']))
    const desk = createCoachDesk(d.client, 'c')
    const first = await desk.overview()
    d.asked.length = 0
    expect(await desk.overview()).toBe(first)
    expect(d.asked).toEqual(['coaching(trainee_id, started_at)'])
    vi.setSystemTime(Date.now() + FRESH_MS)
    expect(await desk.overview()).not.toBe(first)
  })
  it('an ended coaching disappears at once', async () => {
    const t = tables(['a', 'b'])
    const desk = createCoachDesk(db(t).client, 'c')
    expect(await desk.overview()).toHaveLength(2)
    t.coaching = t.coaching.filter((c) => c.trainee_id !== 'b')
    expect((await desk.overview()).map((r) => r.trainee.id)).toEqual(['a'])
  })
  it('a changed plan is loaded fresh', async () => {
    const d = db(tables(['a']))
    const client = { ...d.client, rpc: async () => ({ error: null }) } as unknown as SupabaseClient
    const desk = createCoachDesk(client, 'c')
    const first = await desk.overview()
    await desk.removeSession('w', TODAY)
    expect(await desk.overview()).not.toBe(first)
  })
  it('no runners: asks nothing more', async () => {
    const d = db(tables([]))
    expect(await createCoachDesk(d.client, 'c').overview()).toEqual([])
    expect(d.asked).toHaveLength(1)
  })
  it.each(['coaching', 'account', 'avatar', 'runner_profile', 'run', 'plan_week'])(
    'an unreadable %s is an error, never half a dashboard',
    async (table) => {
      await expect(overview(tables(['a']), table)).rejects.toThrow()
    },
  )
})
