import { addDays } from './dates'
import type { Profile, Run } from './types'

/**
 * Novice = can't run 30 minutes non-stop OR hasn't run regularly in the last 3 months.
 * Novices start their plan in a base phase (M5).
 */
export function isNovice(p: Pick<Profile, 'canRun30Min' | 'ranRegularly3Months'>): boolean {
  return !p.canRun30Min || !p.ranRegularly3Months
}

/** A novice picking the marathon gets a strong warning and a suggested path. They may continue. */
export function needsMarathonWarning(
  p: Pick<Profile, 'canRun30Min' | 'ranRegularly3Months' | 'distanceClass'>,
): boolean {
  return isNovice(p) && p.distanceClass === 'marathon'
}

/** For people who brought runs instead of answering: worked out from the runs. PLACEHOLDER rules. */
export function fitnessFromRuns(
  runs: readonly Pick<Run, 'date' | 'durationSec'>[],
  today: string,
): Pick<Profile, 'canRun30Min' | 'ranRegularly3Months'> {
  return {
    canRun30Min: runs.some((r) => r.durationSec >= 1800),
    ranRegularly3Months: runs.filter((r) => r.date >= addDays(today, -90)).length >= 10,
  }
}
