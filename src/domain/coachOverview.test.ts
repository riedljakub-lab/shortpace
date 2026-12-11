import { describe, expect, it } from 'vitest'
import { SAMPLE_PROFILE, sampleRun } from '../test/fixtures'
import { runnerOverview, type OverviewInput } from './coachOverview'
import { addDays, WEEKDAY_IDS } from './dates'
import type { SessionKind, WeekPlan } from './plan'
import type { Run } from './types'

const MONDAY = '2026-11-30'
const TODAY = '2026-12-02' // Wednesday; the 7 full days are Wed 25 Nov to Tue 1 Dec
const week = (startDate: string, kinds: SessionKind[]): WeekPlan => ({
  weekNumber: 1,
  phase: 'build',
  startDate,
  days: WEEKDAY_IDS.map((day, i) => ({
    day,
    date: addDays(startDate, i),
    session: { kind: kinds[i] ?? 'rest', title: '', detail: '', hard: false },
  })),
})
const none = [week('2026-11-23', []), week(MONDAY, [])]
const runs = (...list: [date: string, km?: number, over?: Partial<Run>][]) =>
  list.map(([date, distanceKm = 5, over], i) =>
    sampleRun({ id: `r${i}`, date, distanceKm, ...over }),
  )
const look = (over: Partial<OverviewInput> = {}) =>
  runnerOverview({
    profile: { ...SAMPLE_PROFILE, classChosenOn: '2026-06-01' },
    runs: [],
    weeks: none,
    coachedSince: '2026-06-01',
    today: TODAY,
    ...over,
  })
const missed = (over: Partial<OverviewInput>) =>
  look(over).attention.find((a) => a.kind === 'missed')
const jump = (over: Partial<OverviewInput>) => look(over).attention.find((a) => a.kind === 'jump')

describe('missed sessions', () => {
  // Wed 25 and Sun 29 Nov, Tue 1 Dec
  const three = [
    week('2026-11-23', ['rest', 'rest', 'easy', 'rest', 'rest', 'rest', 'long']),
    week(MONDAY, ['rest', 'quality', 'easy', 'easy']),
  ]
  it('two missing need attention, one does not', () => {
    expect(missed({ weeks: three })).toMatchObject({ missed: 3, planned: 3 })
    expect(missed({ weeks: three, runs: runs(['2026-11-25']) })).toMatchObject({ missed: 2 })
    expect(missed({ weeks: three, runs: runs(['2026-11-25'], ['2026-12-01']) })).toBeUndefined()
  })
  it('counts: a run moved to another day is fine, two on one day are one', () => {
    expect(missed({ weeks: three, runs: runs(['2026-11-26'], ['2026-11-30']) })).toBeUndefined()
    expect(missed({ weeks: three, runs: runs(['2026-11-26'], ['2026-11-26']) })).toMatchObject({
      missed: 2,
    })
  })
  it('looks at seven full days: not today, not the eighth day back', () => {
    const day8 = [week('2026-11-23', ['easy', 'easy', 'easy']), week(MONDAY, [])]
    expect(missed({ weeks: day8 })).toBeUndefined()
    const today = [week('2026-11-23', []), week(MONDAY, ['easy', 'rest', 'easy'])]
    expect(missed({ weeks: today })).toBeUndefined()
    expect(missed({ weeks: three, runs: runs(['2026-11-24'], ['2026-12-02']) })).toMatchObject({
      missed: 3,
    })
  })
  it('strength and rest are not runs', () => {
    const w = [week('2026-11-23', []), week(MONDAY, ['strength', 'strength'])]
    expect(missed({ weeks: w })).toBeUndefined()
    const all: SessionKind[] = Array.from({ length: 7 }, () => 'strength')
    expect(missed({ weeks: [week('2026-11-23', all), week(MONDAY, all)] })).toBeUndefined()
  })
  it('days up to the start of the coaching or of the plan do not count', () => {
    const profile = { ...SAMPLE_PROFILE, classChosenOn: '2026-11-25' }
    for (const over of [{ coachedSince: '2026-11-25' }, { profile }]) {
      expect(missed({ weeks: three, ...over })).toMatchObject({ missed: 2, planned: 2 })
    }
    expect(missed({ weeks: three, coachedSince: '2026-11-29' })).toBeUndefined()
    expect(missed({ weeks: three, coachedSince: TODAY })).toBeUndefined()
  })
  it('someone who never opened the app is measured against the generated week', () => {
    // run days Tue, Thu, Sat: Thu 26, Sat 28, Tue 1
    expect(missed({ weeks: [] })).toMatchObject({ missed: 3, planned: 3 })
  })
})

describe('big jump', () => {
  const base: Parameters<typeof runs>[number] = ['2026-11-20', 10]
  it('exactly 10% is fine, a bit more is not', () => {
    expect(jump({ runs: runs(base, ['2026-11-30', 11]) })).toBeUndefined()
    expect(jump({ runs: runs(base, ['2026-11-30', 11.2]) })).toEqual({
      kind: 'jump',
      date: '2026-11-30',
      km: 11.2,
      overPct: 12,
      longestKm: 10,
    })
  })
  it('for seven days, today included; a run in the future is ignored', () => {
    expect(jump({ runs: runs(base, ['2026-11-26', 15]) })).toBeDefined()
    expect(jump({ runs: runs(base, ['2026-11-25', 15]) })).toBeUndefined()
    expect(jump({ runs: runs(base, [TODAY, 15]) })).toBeDefined()
    expect(look({ runs: runs(base, ['2026-12-03', 15]) }).attention).toEqual([])
  })
  it('shows the biggest one, and nothing after a long break', () => {
    const list = runs(base, ['2026-11-28', 20], ['2026-11-27', 12], ['2026-11-29', 23])
    expect(jump({ runs: list })).toMatchObject({ km: 20 })
    expect(jump({ runs: runs(['2026-10-01', 10], [TODAY, 20]) })).toBeUndefined()
  })
  it('uses the answer from onboarding when there are no runs yet', () => {
    const profile = { ...SAMPLE_PROFILE, classChosenOn: '2026-11-21', longestRunKm30d: 8 }
    expect(jump({ profile, runs: runs([TODAY, 12]) })).toMatchObject({ longestKm: 8 })
  })
})

describe('tired', () => {
  const hard = { effort: 8 }
  it('two hard easy runs and no rest since', () => {
    const list = runs(['2026-12-01', 5, hard], ['2026-11-29', 5, hard])
    expect(look({ runs: list }).attention).toMatchObject([{ kind: 'tired', runs: [{}, {}] }])
    expect(look({ runs: list.slice(1) }).attention).toEqual([])
    expect(look({ runs: list, today: '2026-12-03' }).attention).toEqual([])
  })
})

describe('the numbers on the card', () => {
  it('this week: days run, days planned until Sunday, km until today', () => {
    const weeks = [
      week('2026-11-23', []),
      week(MONDAY, ['easy', 'rest', 'strength', 'easy', 'rest', 'rest', 'long']),
    ]
    const list = runs(['2026-11-29', 9], [MONDAY, 5], [MONDAY, 1], [TODAY, 6], ['2026-12-03', 50])
    expect(look({ weeks, runs: list }).thisWeek).toEqual({ done: 2, planned: 3, km: 12 })
  })
  it('keeps 14 days of load, the longest run and the efforts of this week', () => {
    const list = runs(
      ['2026-11-23', 4],
      [MONDAY, 12, { type: 'long', effort: 4 }],
      [TODAY, 6, { type: 'fast', effort: 8 }],
      ['2026-12-03', 50], // later this week: not run yet
    )
    const o = look({ runs: list, weeks: [week(MONDAY, ['long', 'rest', 'easy', 'quality'])] })
    expect(o.days).toHaveLength(14)
    expect(o.days[0]).toMatchObject({ date: '2026-11-23', easy: 4, long: 0, hard: 0 })
    expect(o.days[7]).toMatchObject({ date: MONDAY, long: 12, due: true })
    expect(o.days[9]).toMatchObject({ hard: 6, due: true })
    expect(o.longest).toEqual({ date: MONDAY, km: 12, type: 'long' })
    expect(o.efforts).toEqual([2, 4])
    expect(o.lastRun).toBe(TODAY)
  })
})

describe('squadWeek', () => {
  const plan = [week(MONDAY, ['easy', 'easy', 'easy', 'easy'])]
  const squad = (...lists: Run[][]) =>
    import('./coachOverview').then(({ squadWeek }) =>
      squadWeek(
        lists.map((list) => look({ runs: list, weeks: plan })),
        TODAY,
      ),
    )

  it('adds up the squad: plan kept so far, effort and km by day', async () => {
    const s = await squad(
      runs([MONDAY, 5, { effort: 4 }], ['2026-12-01', 5, { effort: 8 }]),
      runs([TODAY, 7, { effort: 6 }]),
    )
    // Due: Monday and Tuesday for both, and today for the one who already ran.
    expect(s).toMatchObject({ done: 3, planned: 8, km: 17, onPlanPct: 60, avgEffort: 3 })
    expect(s.days[7]).toMatchObject({ easy: 5, planned: 0 })
    expect(s.days[10]).toMatchObject({ easy: 0, due: true })
  })
  it('has nothing to rate without runners or runs', async () => {
    expect(await squad()).toMatchObject({ km: 0, onPlanPct: null, avgEffort: null, days: [] })
  })
})
