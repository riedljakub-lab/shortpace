import type { RunType } from '../../config/runTypes'
import { formatShortDate } from '../../domain/dates'
import { formatKm } from '../../domain/pace'
import type { DayPlan, PlannedSession, SessionKind } from '../../domain/plan'
import type { Run } from '../../domain/types'

/** How far ahead a runner can look and a coach can edit (also checked in the database). */
export const MAX_WEEKS_AHEAD = 4

/** "11 km", "40 min", "11 km · 60 min", or '' for rest days. */
export function sessionTarget(session: PlannedSession): string {
  const parts = []
  if (session.targetKm !== undefined) parts.push(`${formatKm(session.targetKm)} km`)
  if (session.targetMin !== undefined) parts.push(`${session.targetMin} min`)
  return parts.join(' · ')
}

/** Plan sessions you log as a run, and the run type they become. Strength and rest aren't runs. */
const LOGGED_AS: Partial<Record<SessionKind, RunType>> = {
  easy: 'easy',
  long: 'long',
  quality: 'fast',
}

/**
 * What a day of the plan asks of you now:
 * - 'done': a run is logged that day;
 * - 'todo': a planned run today or earlier that has no run yet ("Did it" or "Adjust");
 * - null: future days, rest, strength, or a session the coach removed.
 */
export function dayAction(
  day: DayPlan,
  today: string,
  runs: readonly Pick<Run, 'date'>[],
): 'done' | 'todo' | null {
  if (day.free || !LOGGED_AS[day.session.kind]) return null
  if (runs.some((r) => r.date === day.date)) return 'done'
  return day.date <= today ? 'todo' : null
}

/** "Did it": the Log form with date, distance and type of the planned run. */
export function logLinkFor(day: DayPlan): string {
  const params = new URLSearchParams({
    date: day.date,
    type: LOGGED_AS[day.session.kind] ?? 'easy',
  })
  if (day.session.targetKm !== undefined) params.set('km', String(day.session.targetKm))
  return `/log?${params.toString()}`
}

/** "Adjust": the start of a message to your coach, finished by you. */
export function adjustText(day: DayPlan): string {
  const target = sessionTarget(day.session)
  return `About ${formatShortDate(day.date)}, ${day.session.title}${target ? ` ${target}` : ''}: `
}
