// Type and effort of imported runs. Garmin records neither the way ShortPace does.
import { IMPORTED_EFFORT, LONG_RUN_RULE, TYPE_KEYWORDS } from '../config/importRules'
import { EASY_EFFORT, FAST_FROM_INTENSITY } from '../config/intensity'
import type { RunType } from '../config/runTypes'
import { intensityOf, personalMaxHr } from '../domain/intensity'
import type { Run } from '../domain/types'

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2
}

function typeFromTitle(title: string): RunType | null {
  const text = title.toLowerCase()
  if (TYPE_KEYWORDS.race.some((w) => text.includes(w))) return 'race'
  if (TYPE_KEYWORDS.fast.some((w) => text.includes(w))) return 'fast'
  return null
}

/**
 * Title first, then distance, then heart rate. `known` are runs already in the log: they only
 * help find your max heart rate.
 */
export function classifyImported(
  runs: readonly Omit<Run, 'type' | 'effort'>[],
  age: number | null,
  known: readonly Run[] = [],
): Run[] {
  const longFrom = Math.max(
    LONG_RUN_RULE.minKm,
    LONG_RUN_RULE.timesMedian * median(runs.map((r) => r.distanceKm)),
  )
  const maxHr = age === null ? null : personalMaxHr(age, [...known, ...runs])
  return runs.map((run) => {
    const intensity = maxHr === null ? null : intensityOf(run, maxHr)
    let type: RunType = 'easy'
    const fromTitle = run.notes ? typeFromTitle(run.notes) : null
    if (fromTitle) type = fromTitle
    else if (run.distanceKm >= longFrom) type = 'long'
    else if (intensity !== null && intensity >= FAST_FROM_INTENSITY) type = 'fast'
    const effort =
      type === 'easy' && intensity !== null ? EASY_EFFORT[intensity] : IMPORTED_EFFORT[type]
    return { ...run, type, effort }
  })
}
