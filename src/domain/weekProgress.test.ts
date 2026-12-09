import { describe, expect, it } from 'vitest'
import { sampleRun } from '../test/fixtures'
import type { DayPlan, PlannedSession, WeekPlan } from './plan'
import { weekProgress } from './weekProgress'

const run = (km?: number): PlannedSession => ({
  kind: 'easy',
  title: 'Easy run',
  detail: '',
  hard: false,
  targetKm: km,
  targetMin: km === undefined ? 40 : undefined,
})
const rest: PlannedSession = { kind: 'rest', title: 'Rest day', detail: '', hard: false }
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const

// Mon 30 Nov - Sun 6 Dec 2026. Runs planned Tue 6 km, Thu (40 min), Sat 10 km.
function week(over: Partial<Record<number, Partial<DayPlan>>> = {}): WeekPlan {
  const sessions = [rest, run(6), rest, run(), rest, run(10), rest]
  return {
    weekNumber: 13,
    phase: 'build',
    startDate: '2026-11-30',
    days: sessions.map((session, i) => ({
      day: DAYS[i] ?? 'mon',
      date: i === 0 ? '2026-11-30' : `2026-12-0${i}`,
      session,
      ...over[i],
    })),
  }
}

describe('weekProgress', () => {
  it('marks each day: done, missed, today, rest, planned', () => {
    const w = weekProgress(week(), [], '2026-12-03')
    expect(w.days.map((d) => d.state)).toEqual([
      'rest',
      'missed',
      'rest',
      'today',
      'rest',
      'planned',
      'rest',
    ])
    expect(w.todayIndex).toBe(3)
  })

  it('a run counts as done, also on a rest day, and today turns done once logged', () => {
    const w = weekProgress(
      week(),
      [
        sampleRun({ id: 'a', date: '2026-12-01', distanceKm: 6.04 }),
        sampleRun({ id: 'b', date: '2026-12-02', distanceKm: 3 }),
        sampleRun({ id: 'c', date: '2026-12-03', distanceKm: 5 }),
        sampleRun({ id: 'd', date: '2026-12-03', distanceKm: 2 }),
      ],
      '2026-12-03',
    )
    expect(w.days.map((d) => d.state).slice(0, 4)).toEqual(['rest', 'done', 'done', 'done'])
    expect(w.days[3]?.doneKm).toBe(7)
    expect(w.doneKm).toBe(16)
    // Rest-day runs add km but are not planned runs.
    expect(w.doneRuns).toBe(2)
    expect(w.plannedRuns).toBe(3)
  })

  it('adds up km without floating-point noise', () => {
    const w = weekProgress(
      week(),
      [
        sampleRun({ id: 'a', date: '2026-12-01', distanceKm: 0.1 }),
        sampleRun({ id: 'b', date: '2026-12-02', distanceKm: 0.2 }),
      ],
      '2026-12-03',
    )
    expect(w.doneKm).toBe(0.3)
  })

  it('sums planned km only from sessions that have a distance', () => {
    const w = weekProgress(week(), [], '2026-12-03')
    expect(w.plannedKm).toBe(16)
    expect(w.days.map((d) => d.plannedKm)).toEqual([null, 6, null, null, null, 10, null])
  })

  it('a session the coach removed is a rest day', () => {
    const w = weekProgress(week({ 1: { free: true } }), [], '2026-12-03')
    expect(w.days[1]?.state).toBe('rest')
    expect(w.plannedRuns).toBe(2)
    expect(w.plannedKm).toBe(10)
  })

  it('a run in the future is not done yet, and runs outside the week are ignored', () => {
    const w = weekProgress(
      week(),
      [
        sampleRun({ id: 'a', date: '2026-12-05', distanceKm: 9 }),
        sampleRun({ id: 'b', date: '2026-11-29', distanceKm: 9 }),
      ],
      '2026-12-03',
    )
    expect(w.days[5]?.state).toBe('planned')
    expect(w.doneKm).toBe(9)
    expect(weekProgress(week(), [], '2026-12-10').todayIndex).toBe(-1)
  })
})

describe('formatDateRange', () => {
  it('names the month once inside a month, twice across months', async () => {
    const { formatDateRange } = await import('./dates')
    expect(formatDateRange('2026-12-01', '2026-12-07')).toBe('1–7 Dec')
    expect(formatDateRange('2026-11-30', '2026-12-06')).toBe('30 Nov–6 Dec')
    expect(formatDateRange('2026-12-28', '2027-01-03')).toBe('28 Dec–3 Jan')
  })
})
