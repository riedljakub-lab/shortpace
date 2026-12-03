import { describe, expect, it } from 'vitest'
import { BADGES } from '../config/badges'
import { SAMPLE_PROFILE, sampleRun } from '../test/fixtures'
import { badgeStats, badgeViews } from './badges'
import { addDays } from './dates'
import type { EarningEvent } from './economy'
import type { Profile, Run } from './types'

const TODAY = '2026-12-31'
const profile: Profile = { ...SAMPLE_PROFILE, classChosenOn: '2026-06-01', longestRunKm30d: 0 }
const views = (runs: Run[], events: EarningEvent[] = [], kept: string[] = []) =>
  badgeViews(badgeStats(profile, runs, events, TODAY), new Set(kept))
const has = (runs: Run[], events: EarningEvent[] = []) =>
  views(runs, events)
    .filter((b) => b.earned)
    .map((b) => b.id)
/** n runs, one every 3 days back from yesterday. */
const many = (n: number, over: Partial<Run> = {}) =>
  Array.from({ length: n }, (_, i) =>
    sampleRun({ id: `r${i}`, date: addDays(TODAY, -1 - 3 * i), distanceKm: 4, ...over }),
  )
const ev = (kind: EarningEvent['kind'], dates: string[]): EarningEvent[] =>
  dates.map((date) => ({ date, kind, xp: 1, coins: 1, label: '' }))
const sundays = (n: number, from = '2026-12-27') =>
  Array.from({ length: n }, (_, i) => addDays(from, -7 * i))

describe('badges', () => {
  it('twelve, with unique ids', () => {
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(12)
  })
  it('nothing before the first run of 1 km', () => {
    expect(has([])).toEqual([])
    expect(has(many(1, { distanceKm: 0.99 }))).toEqual([])
    expect(has(many(1, { distanceKm: 1 }))).toEqual(['first-run'])
  })
  it('distances: one below and exactly at each border', () => {
    // Build up slowly so nothing is a big jump.
    const ladder = (top: number) =>
      [
        4, 4.4, 4.8, 5.2, 5.7, 6.2, 6.8, 7.4, 8.1, 8.9, 9.7, 10.6, 11.6, 12.7, 13.9, 15.2, 16.7,
        18.3, 20.1, 22,
      ]
        .filter((k) => k < top)
        .concat(top)
        .map((km, i) =>
          sampleRun({ id: `l${i}`, date: addDays('2026-08-01', 7 * i), distanceKm: km }),
        )
    const ids = (top: number) => has(ladder(top)).filter((id) => id.startsWith('run-'))
    expect(ids(4.99)).toEqual([])
    expect(ids(5)).toEqual(['run-5k'])
    expect(ids(9.99)).toEqual(['run-5k'])
    expect(ids(10)).toEqual(['run-5k', 'run-10k'])
    expect(ids(21.09)).toEqual(['run-5k', 'run-10k'])
    expect(ids(21.1)).toEqual(['run-5k', 'run-10k', 'run-half'])
  })
  it('a big jump never unlocks a distance badge; a fresh start does', () => {
    const jump = [
      sampleRun({ id: 'a', date: '2026-12-01', distanceKm: 4 }),
      sampleRun({ id: 'b', date: '2026-12-10', distanceKm: 10 }),
    ]
    expect(has(jump)).toEqual(['first-run'])
    expect(has([sampleRun({ date: '2026-12-10', distanceKm: 10 })])).toContain('run-10k')
  })
  it('totals: km and climbing', () => {
    expect(has(many(25, { distanceKm: 3.99 }))).not.toContain('total-100')
    expect(has(many(25))).toContain('total-100')
    const climb = (m: number) => has(many(10, { elevationGainM: m / 10 })).includes('climb-1000')
    expect(climb(990)).toBe(false)
    expect(climb(1000)).toBe(true)
    expect(has(many(10))).not.toContain('climb-1000') // unknown climbing is none
  })
  it('only runs since your start count, and nothing in the future', () => {
    const old = many(30).map((r) => ({ ...r, date: addDays(r.date, -400) }))
    expect(has(old)).toEqual([])
    expect(has([sampleRun({ date: '2027-01-01' })])).toEqual([])
  })
  it('weeks, streaks and rest days come from what was paid', () => {
    expect(has([], ev('week-complete', sundays(1)))).toEqual(['week-1'])
    expect(has([], ev('week-complete', sundays(3)))).not.toContain('streak-4')
    expect(has([], ev('week-complete', sundays(4)))).toContain('streak-4')
    const broken = [...sundays(3), ...sundays(3, '2026-11-29')]
    expect(has([], ev('week-complete', broken))).not.toContain('streak-4')
    expect(has([], ev('week-complete', sundays(11)))).not.toContain('streak-12')
    expect(has([], ev('week-complete', sundays(12)))).toContain('streak-12')
    const rest = (n: number) => ev('rest-day', sundays(n))
    expect(has([], rest(9))).toEqual([])
    expect(has([], rest(10))).toEqual(['rest-10'])
  })
  it('easy runs at effort 4 or lower', () => {
    const easy = (n: number, effort = 4) =>
      has(many(n, { type: 'easy', effort })).includes('easy-10')
    expect(easy(9)).toBe(false)
    expect(easy(10)).toBe(true)
    expect(easy(10, 5)).toBe(false)
    expect(has(many(10, { type: 'long', effort: 3 }))).not.toContain('easy-10')
  })
  it('a kept badge stays earned when its runs are gone', () => {
    expect(views([], [], ['total-500']).find((b) => b.id === 'total-500')?.earned).toBe(true)
  })
  it('says how far it is, never past the goal', () => {
    const v = views(many(3, { distanceKm: 4.27 }), [], [])
    expect(v.find((b) => b.id === 'total-100')?.progress).toBe('12.8 of 100 km')
    expect(v.find((b) => b.id === 'first-run')?.progress).toBe('1 of 1 runs')
    expect(v.find((b) => b.id === 'run-5k')?.progress).toBe('4.2 of 5 km longest run')
  })
})
