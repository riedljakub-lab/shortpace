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
  it('four weeks, oldest first, empty weeks included', () => {
    const list = runs(
      ['2026-11-08', 99],
      ['2026-11-09', 1],
      ['2026-11-15', 2],
      ['2026-11-29', 4],
      [MONDAY, 5],
      ['2026-12-03', 50], // later this week: not run yet
    )
    expect(look({ runs: list }).weeks).toEqual([
      { monday: '2026-11-09', km: 3 },
      { monday: '2026-11-16', km: 0 },
      { monday: '2026-11-23', km: 4 },
      { monday: MONDAY, km: 5 },
    ])
  })
})

describe('squadWeek', () => {
  it('adds up run days and km, and counts who needs the coach', async () => {
    const { squadWeek } = await import('./coachOverview')
    const o = (done: number, planned: number, km: number, needs = false) => ({
      thisWeek: { done, planned, km },
      weeks: [],
      attention: needs ? [{ kind: 'tired' as const, runs: [] }] : [],
    })
    expect(squadWeek([o(2, 3, 12.25), o(0, 3, 0, true), o(1, 2, 5.1)])).toEqual({
      done: 3,
      planned: 8,
      km: 17.4,
      needYou: 1,
    })
    expect(squadWeek([])).toEqual({ done: 0, planned: 0, km: 0, needYou: 0 })
  })
})
