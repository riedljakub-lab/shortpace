import type { SupabaseClient } from '@supabase/supabase-js'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_LOOK } from '../../config/look'
import { createCoachDesk, type RunnerData } from '../../data/coachDesk'
import { DataContext } from '../../data/dataContext'
import type { DataSource } from '../../data/dataSource'
import { SAMPLE_PROFILE, sampleRun } from '../../test/fixtures'
import { CoachDashboardPage } from './CoachDashboardPage'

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

describe('coach dashboard', () => {
  it('puts who needs attention first, with the reason in words', async () => {
    const jumpy = runner('Jumpy', { runs: [run('2026-11-20', 8), run('2026-11-30', 18)] })
    const tired = runner('Tired', {
      runs: [run('2026-12-01', 6, { effort: 9 }), run('2026-11-29', 6, { effort: 8 })],
    })
    const away = runner('Away', { coachedSince: '2026-06-01' })
    await page(async () => [runner('Anna'), away, jumpy, tired])
    const needy = within(list('Needs attention')).getAllByRole('link')
    expect(needy.map((l) => l.getAttribute('href'))).toEqual(
      ['Away', 'Jumpy', 'Tired'].map((n) => `/coach/runner/${n}`),
    )
    expect(needy[0]).toHaveTextContent('3 of 3 planned runs missing in the last 7 days.')
    expect(needy[1]).toHaveTextContent(
      '18 km on Mon 30 Nov, 125% longer than the longest run in the 30 days before (8 km).',
    )
    expect(needy[2]).toHaveTextContent(
      '2 Zone 2 runs felt hard (Sun 29 Nov: 4/5, Tue 1 Dec: 5/5), no rest day since.',
    )
    const rest = within(list('Everyone else')).getAllByRole('link')
    expect(rest).toHaveLength(1)
    expect(rest[0]).toHaveTextContent('Anna Real Anna This week: 0 of 3 run days, 0 km')
  })
  it('reads the bars out as text, and an empty month is not a broken bar', async () => {
    const runs = [run('2026-11-12', 10.4), run('2026-11-30', 7.25)]
    await page(async () => [runner('Anna', { runs }), runner('Bob')])
    const text = 'Km per week: 9 Nov 10 km, 16 Nov 0 km, 23 Nov 0 km, This week 7.3 km.'
    const [anna, bob] = within(list('Your runners')).getAllByRole('link')
    expect(anna).toHaveTextContent(text)
    expect(screen.getAllByText(/^Km per week/)[0]).toHaveClass('sr-only')
    const heights = (el?: HTMLElement) =>
      [...(el?.querySelectorAll<HTMLElement>('[data-bar]') ?? [])].map((b) => b.style.height)
    expect(heights(anna)[0]).toBe('100%')
    expect(parseFloat(heights(anna)[3] ?? '')).toBeCloseTo((7.25 / 10.4) * 100, 1)
    expect(heights(bob)).toEqual(['0px', '0px', '0px', '0px'])
    // This week is the darker bar, so it reads as "now" in greyscale too.
    const bars = [...(anna?.querySelectorAll('[data-bar]') ?? [])]
    expect(bars.map((b) => b.classList.contains('bg-chart-hard'))).toEqual([
      false,
      false,
      false,
      true,
    ])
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
    expect(screen.getByText('Anna')).toBeVisible()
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
    expect(screen.queryByText('Anna')).toBeNull()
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
