import type { DistanceClassId } from '../config/distances'
import type { Look } from '../config/look'
import type { Category } from '../config/terrain'
import type { RunFocus, RunType } from '../config/runTypes'
import type { Weekday } from './dates'

/** "unspecified" = "Prefer not to say"; comparisons then use the men's thresholds as a neutral default. */
export const SEXES = ['men', 'women', 'unspecified'] as const
export type Sex = (typeof SEXES)[number]

/** What we know about current fitness. Feeds the reality check in M3. */
export type Baseline =
  | { kind: 'race'; distance: DistanceClassId; timeSec: number }
  | { kind: 'easyPace'; secPerKm: number }
  | { kind: 'unknown' }

/** Everything onboarding collects. Saved through src/storage. */
export interface Profile {
  look: Look
  distanceClass: DistanceClassId
  category: Category
  /** Local date (YYYY-MM-DD) the class was picked; starts the 30-day lock. */
  classChosenOn: string
  sex: Sex
  age: number
  runDays: Weekday[]
  longRunDay: Weekday
  longestRunKm30d: number
  canRun30Min: boolean
  ranRegularly3Months: boolean
  baseline: Baseline
  goalPaceSecPerKm: number
  /** ISO timestamp. */
  createdAt: string
}

/** One logged run. Saved through src/storage. */
export interface Run {
  id: string
  /** Local date YYYY-MM-DD. */
  date: string
  distanceKm: number
  durationSec: number
  type: RunType
  /** Stored 1–10 (1 = very easy, 10 = all-out); the form asks 1–5 and saves 2, 4, 6, 8, 10. */
  effort: number
  /** Metres climbed. Missing = unknown, 0 = flat. */
  elevationGainM?: number
  avgHeartRate?: number
  /** Highest heart rate of the run. Never below the average. */
  maxHeartRate?: number
  notes?: string
  /** Optional pace per km in seconds, e.g. [331, 328, 340]. */
  splitsSecPerKm?: number[]
  /** Fast runs only: sprints, hills or intervals. */
  focus?: RunFocus
  /** Where it came from: typed in, or imported from a Garmin CSV (M9). */
  source: 'manual' | 'garmin'
  /** ISO timestamp. */
  createdAt: string
}
