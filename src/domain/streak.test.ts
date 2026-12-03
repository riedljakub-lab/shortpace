import { describe, expect, it } from 'vitest'
import { SAMPLE_PROFILE, sampleRun } from '../test/fixtures'
import type { EarningEvent } from './economy'
import { generateWeekPlan } from './plan'
import { bestStreak, currentStreak, weekStatus } from './streak'

const done = (...sundays: string[]): EarningEvent[] =>
  sundays.map((date) => ({ date, kind: 'week-complete', xp: 25, coins: 10, label: '' }))

describe('streak', () => {
  it('counts complete weeks in a row up to last week; this week cannot break it', () => {
    const e = done('2026-11-15', '2026-11-22', '2026-11-29')
    expect(currentStreak(e, '2026-11-30')).toBe(3)
    expect(currentStreak(e, '2026-12-06')).toBe(3) // Sunday: this week is not over
    expect(currentStreak(e, '2026-12-07')).toBe(0)
    expect(currentStreak(done('2026-11-15', '2026-11-29'), '2026-12-01')).toBe(1)
  })
  it('finds the longest streak, across the new year, in any order', () => {
    expect(bestStreak(done('2027-01-03', '2026-12-27', '2026-12-20', '2027-01-17'))).toBe(3)
    expect(bestStreak(done('2026-12-27', '2026-12-27'))).toBe(1)
    expect(bestStreak([])).toBe(0)
    const rest: EarningEvent = { date: '2026-12-20', kind: 'rest-day', xp: 5, coins: 2, label: '' }
    expect(bestStreak([rest])).toBe(0)
  })
})

describe('this week', () => {
  // Tue quality, Thu easy, Sat long.
  const week = generateWeekPlan({
    profile: SAMPLE_PROFILE,
    weekOf: '2026-11-30',
    longestRecentKm: 8,
  })
  const status = (
    runs: ReturnType<typeof sampleRun>[],
    start = '2026-09-01',
    today = '2026-12-03',
  ) => weekStatus({ events: [], week, runs, start, today })
  it('run days, not entries; at least 1 km; nothing from next week or the future', () => {
    const runs = [
      sampleRun({ id: 'a', date: '2026-12-01' }),
      sampleRun({ id: 'b', date: '2026-12-01' }),
      sampleRun({ id: 'c', date: '2026-11-29' }),
      sampleRun({ id: 'd', date: '2026-12-02', distanceKm: 0.99 }),
      sampleRun({ id: 'e', date: '2026-12-03', distanceKm: 1 }),
      sampleRun({ id: 'f', date: '2026-12-05' }),
    ]
    expect(status(runs)).toEqual({ streak: 0, hadWeeks: false, done: 2, planned: 3 })
  })
  it('only planned days from your start count', () => {
    expect(status([sampleRun({ id: 'a', date: '2026-12-01' })], '2026-12-02')).toMatchObject({
      done: 0,
      planned: 2,
    })
  })
  it('knows whether there was a streak before', () => {
    const s = weekStatus({
      events: done('2026-11-15'),
      week,
      runs: [],
      start: '2026-09-01',
      today: '2026-12-03',
    })
    expect(s).toMatchObject({ streak: 0, hadWeeks: true })
  })
})
