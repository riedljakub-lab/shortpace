import { formatKm } from '../../domain/pace'
import type { PlannedSession } from '../../domain/plan'

/** How far ahead a runner can look and a coach can edit (also checked in the database). */
export const MAX_WEEKS_AHEAD = 4

/** "11 km", "40 min", "11 km · 60 min", or '' for rest days. */
export function sessionTarget(session: PlannedSession): string {
  const parts = []
  if (session.targetKm !== undefined) parts.push(`${formatKm(session.targetKm)} km`)
  if (session.targetMin !== undefined) parts.push(`${session.targetMin} min`)
  return parts.join(' · ')
}
