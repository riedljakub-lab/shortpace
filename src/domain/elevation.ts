// Climbing as extra flat distance. The factor is a rule of thumb, see config/terrain.ts.
import { LOG_LIMITS } from '../config/logRules'
import { CLIMB_M_PER_FLAT_KM, GOAL_CHECK_DAYS, OUTLIER } from '../config/terrain'
import { addDays } from './dates'
import { paceFromTime } from './pace'
import type { Run } from './types'

export const flatKm = (km: number, climbM: number): number => km + climbM / CLIMB_M_PER_FLAT_KM

/** Pace below this can't be right: one broken barometer must not count as fitness. */
export function fastestBelievable(paces: readonly number[]): number {
  const sorted = [...paces].sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0
  return Math.max(
    LOG_LIMITS.fastestPaceSecPerKm,
    sorted.length >= OUTLIER.minRuns ? median * OUTLIER.fasterThanShareOfMedian : 0,
  )
}

/** How many km a run counts for. */
export type KmOf = (run: Run) => number
export const realKm: KmOf = (run) => run.distanceKm

/**
 * Flat-equivalent km of every run. Unknown climbing counts as none, and so does climbing that
 * can't be right. Judged only by the runs up to that day: a later run never changes an old one.
 */
export function effortKm(runs: readonly Run[]): KmOf {
  const sorted = [...runs].sort((a, b) => a.date.localeCompare(b.date))
  const full = (r: Run) => flatKm(r.distanceKm, r.elevationGainM ?? 0)
  const paces = sorted.map((r) => paceFromTime(r.durationSec, full(r)))
  const known = new Map<Run, number>()
  let first = 0
  let end = 0
  sorted.forEach((run, i) => {
    const from = addDays(run.date, -GOAL_CHECK_DAYS)
    while ((sorted[first]?.date ?? '9') < from) first++
    while (end < sorted.length && (sorted[end]?.date ?? '9') <= run.date) end++
    const ok = (paces[i] ?? 0) >= fastestBelievable(paces.slice(first, end))
    known.set(run, ok ? full(run) : run.distanceKm)
  })
  return (run) => known.get(run) ?? run.distanceKm
}
