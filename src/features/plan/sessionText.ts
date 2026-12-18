import { labelOf, type RunType } from '../../config/runTypes'
import type { TagId } from '../../ui/RunTag'
import { formatShortDate } from '../../domain/dates'
import { formatKm } from '../../domain/pace'
import { hrText } from '../../domain/template'
import type { DayPlan, PlannedSession, SessionKind } from '../../domain/plan'
import type { Run } from '../../domain/types'

/** How far ahead a runner can look and a coach can plan (also checked in the database). */
export const MAX_WEEKS_AHEAD = 52

/** "11 km · 60 min · 120–140 bpm · 300 m up", or '' for rest days. */
export function sessionTarget(session: PlannedSession): string {
  const parts = []
  if (session.targetKm !== undefined) parts.push(`${formatKm(session.targetKm)} km`)
  if (session.targetMin !== undefined) parts.push(`${session.targetMin} min`)
  if (hrText(session)) parts.push(hrText(session))
  if (session.upM !== undefined) parts.push(`${session.upM} m up`)
  return parts.join(' · ')
}

/** Plan sessions you log as a run, and the run type they become. Strength and rest aren't runs. */
const LOGGED_AS: Partial<Record<SessionKind, RunType>> = {
  easy: 'easy',
  long: 'long',
  quality: 'fast',
}

/** The label a session shows. */
export function sessionTag(session: PlannedSession): TagId {
  if (session.kind === 'strength' || session.kind === 'rest') return session.kind
  if (session.focus === 'race') return 'race'
  return labelOf({ type: LOGGED_AS[session.kind] ?? 'easy', focus: session.focus })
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

/**
 * "Did it": the Log form filled in from the planned run (date, km, minutes, type, focus, title, note),
 * so a run that went as planned is one tap on Done.
 */
export function logLinkFor(day: DayPlan): string {
  const params = new URLSearchParams({
    date: day.date,
    type: day.session.focus === 'race' ? 'race' : (LOGGED_AS[day.session.kind] ?? 'easy'),
  })
  if (day.session.targetKm !== undefined) params.set('km', String(day.session.targetKm))
  if (day.session.targetMin !== undefined) params.set('min', String(day.session.targetMin))
  if (day.session.focus && day.session.focus !== 'race') params.set('focus', day.session.focus)
  params.set('title', day.session.title)
  if (day.session.detail) params.set('note', day.session.detail)
  if (day.editedByCoach) params.set('coach', '1')
  return `/log?${params.toString()}`
}

/** "Adjust": the start of a message to your coach, finished by you. */
export function adjustText(day: DayPlan): string {
  const target = sessionTarget(day.session)
  return `About ${formatShortDate(day.date)}, ${day.session.title}${target ? ` ${target}` : ''}: `
}
