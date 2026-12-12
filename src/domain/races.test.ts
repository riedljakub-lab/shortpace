import { describe, expect, it } from 'vitest'
import type { DayPlan, WeekPlan } from './plan'
import { raceTime, upcomingRaces } from './races'

const day = (date: string, over: Partial<DayPlan> = {}, focus?: 'race' | 'hills'): DayPlan => ({
  day: 'sun',
  date,
  session: { kind: 'quality', title: `On ${date}`, detail: '', hard: true, focus, targetKm: 10 },
  ...over,
})
const week = (...days: DayPlan[]): WeekPlan => ({
  weekNumber: 1,
  phase: 'build',
  startDate: days[0]?.date ?? '',
  days,
})

describe('upcoming races', () => {
  it('lists races from today on, soonest first, without removed ones', () => {
    const weeks = [
      week(day('2027-03-14', {}, 'race')),
      week(
        day('2026-12-11', {}, 'race'),
        day('2026-12-12', {}, 'race'),
        day('2026-12-13', {}, 'hills'),
        day('2026-12-14', { free: true }, 'race'),
      ),
    ]
    expect(upcomingRaces(weeks, '2026-12-12').map((r) => r.date)).toEqual([
      '2026-12-12',
      '2027-03-14',
    ])
  })
  it('writes the set time short', () => {
    expect([45, 60, 105, 725].map(raceTime)).toEqual(['45 min', '1:00 h', '1:45 h', '12:05 h'])
  })
})
