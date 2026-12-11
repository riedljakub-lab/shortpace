// One rule for what a day of the plan turned into, shared by the heatmap and the coach's month.
import type { SessionKind, WeekPlan } from './plan'

export type DayState = 'done' | 'missed' | 'planned' | 'rest'

/** Sessions you log as a run. Strength and rest aren't runs. */
export const RUN_SESSIONS: ReadonlySet<SessionKind> = new Set(['easy', 'long', 'quality'])

/** `planned`: the plan has a run that day. Today isn't over, so it is never missed. */
export function dayState(
  date: string,
  { ran, planned, today }: { ran: boolean; planned: boolean; today: string },
): DayState {
  if (ran) return 'done'
  if (!planned) return 'rest'
  return date < today ? 'missed' : 'planned'
}

/** The days a stored plan has a run on, from the day after the plan began. */
export function plannedRunDays(weeks: readonly WeekPlan[], since: string): Set<string> {
  return new Set(
    weeks
      .flatMap((week) => week.days)
      .filter((d) => !d.free && d.date > since && RUN_SESSIONS.has(d.session.kind))
      .map((d) => d.date),
  )
}
