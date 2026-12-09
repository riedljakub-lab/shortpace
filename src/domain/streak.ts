// Complete weeks in a row. Weeks only: a daily streak would push people through rest days.
import { PAYING_RUNS } from '../config/economy'
import { addDays, mondayOf } from './dates'
import type { EarningEvent } from './economy'
import type { SessionKind, WeekPlan } from './plan'
import type { Run } from './types'

const RUNS: ReadonlySet<SessionKind> = new Set(['easy', 'long', 'quality'])

const completeSundays = (events: readonly EarningEvent[]) =>
  [...new Set(events.filter((e) => e.kind === 'week-complete').map((e) => e.date))].sort()

/** Complete weeks in a row, ending with last week. This week isn't over, so it can't break it. */
export function currentStreak(events: readonly EarningEvent[], today: string): number {
  const done = new Set(completeSundays(events))
  let streak = 0
  for (let s = addDays(mondayOf(today), -1); done.has(s); s = addDays(s, -7)) streak++
  return streak
}

/** The longest run of complete weeks ever. */
export function bestStreak(events: readonly EarningEvent[]): number {
  let best = 0
  let run = 0
  let last = ''
  for (const sunday of completeSundays(events)) {
    run = last && addDays(last, 7) === sunday ? run + 1 : 1
    best = Math.max(best, run)
    last = sunday
  }
  return best
}

export interface WeekStatus {
  streak: number
  /** At least one complete week before (so "start again" makes sense). */
  hadWeeks: boolean
  /** Days with a run of at least 1 km this week, up to today. */
  done: number
  /** Run days planned this week, from your start date on. */
  planned: number
}

/** Counted as the reward is: run days, not entries. */
export function weekStatus(input: {
  events: readonly EarningEvent[]
  week: WeekPlan
  runs: readonly Run[]
  start: string
  today: string
}): WeekStatus {
  const { week, start, today } = input
  const from = week.startDate > start ? week.startDate : start
  const days = input.runs
    .filter((r) => r.date >= from && r.date <= today && r.distanceKm >= PAYING_RUNS.minKm)
    .map((r) => r.date)
  return {
    streak: currentStreak(input.events, today),
    hadWeeks: completeSundays(input.events).length > 0,
    done: new Set(days.filter((d) => d <= addDays(week.startDate, 6))).size,
    planned: week.days.filter((d) => d.date >= start && RUNS.has(d.session.kind)).length,
  }
}
