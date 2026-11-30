// The goal check for people who brought their runs: climbing counts as extra flat distance.
import { distanceClass, type DistanceClassId } from '../config/distances'
import { MIN_ESTIMATE_DISTANCE_KM } from '../config/levels'
import { LOG_LIMITS } from '../config/logRules'
import { PROFILE_LIMITS } from '../config/profileRules'
import {
  CLIMB_M_PER_FLAT_KM,
  GOAL_CHECK_DAYS,
  OUTLIER,
  SUGGESTED_PACE_STEP,
  TERRAINS,
  type Category,
  type Terrain,
} from '../config/terrain'
import { addDays } from './dates'
import { paceFromTime, timeFromPace } from './pace'
import { compareWithGoal, realityCheck, type RealityCheck } from './realityCheck'
import { exponentFor, predictTime } from './riegel'
import type { Profile, Run } from './types'

export const flatKm = (km: number, climbM: number): number => km + climbM / CLIMB_M_PER_FLAT_KM

export const checkableRuns = (runs: readonly Run[], today: string): Run[] =>
  runs.filter(
    (r) =>
      r.date >= addDays(today, -GOAL_CHECK_DAYS) &&
      r.date <= today &&
      r.distanceKm >= MIN_ESTIMATE_DISTANCE_KM,
  )

/** Must we ask how hilly the runs usually are? Asphalt without climbing simply counts as flat. */
export function needsTerrain(category: Category, runs: readonly Run[], today: string): boolean {
  return (
    category !== 'asphalt' && checkableRuns(runs, today).some((r) => r.elevationGainM === undefined)
  )
}

/** Leaves out runs that can't be right: one broken barometer must not make any goal "realistic". */
function believable(runs: Run[], climbOf: (r: Run) => number): Run[] {
  const pace = (r: Run) => paceFromTime(r.durationSec, flatKm(r.distanceKm, climbOf(r)))
  const paces = runs.map(pace).sort((a, b) => a - b)
  const median = paces[Math.floor(paces.length / 2)] ?? 0
  const floor = Math.max(
    LOG_LIMITS.fastestPaceSecPerKm,
    paces.length >= OUTLIER.minRuns ? median * OUTLIER.fasterThanShareOfMedian : 0,
  )
  return runs.filter((r) => pace(r) >= floor)
}

export interface GoalCheckInput {
  category: Category
  distanceClass: DistanceClassId
  goalPaceSecPerKm: number
  runs: readonly Run[]
  terrain: Terrain | null
  today: string
}

export interface GoalCheck {
  check: RealityCheck
  /** The run the prediction comes from. */
  evidence: { run: Run; climbM: number; climbIsGuess: boolean; flatKm: number } | null
  /** Climbing assumed for the goal race. */
  goalClimbM: number
}

export function goalCheck(input: GoalCheckInput): GoalCheck {
  const km = distanceClass(input.distanceClass).km
  const perKm =
    input.category === 'asphalt'
      ? 0
      : (TERRAINS.find((t) => t.id === input.terrain)?.climbPerKm ?? 0)
  const climbOf = (r: Run) => r.elevationGainM ?? r.distanceKm * perKm
  const runs = believable(checkableRuns(input.runs, input.today), climbOf)

  // Asphalt races are flat. Otherwise the race is taken to be as hilly as your own runs.
  const totalKm = runs.reduce((sum, r) => sum + r.distanceKm, 0)
  const totalClimb = runs.reduce((sum, r) => sum + climbOf(r), 0)
  const goalClimbM =
    input.category === 'asphalt' || !totalKm ? 0 : Math.round((totalClimb / totalKm) * km)

  let best: { run: Run; timeSec: number } | null = null
  for (const run of runs) {
    const timeSec = predictTime(
      run.durationSec,
      flatKm(run.distanceKm, climbOf(run)),
      flatKm(km, goalClimbM),
      // By real distance: hills must not turn a half marathon into "marathon territory".
      exponentFor(run.distanceKm, km),
    )
    if (!best || timeSec < best.timeSec) best = { run, timeSec }
  }
  const goal = {
    timeSec: timeFromPace(input.goalPaceSecPerKm, km),
    paceSecPerKm: input.goalPaceSecPerKm,
  }
  if (!best) return { check: { status: 'no-baseline', goal }, evidence: null, goalClimbM }
  const climbM = Math.round(climbOf(best.run))
  return {
    check: compareWithGoal(
      { timeSec: best.timeSec, paceSecPerKm: paceFromTime(best.timeSec, km) },
      goal,
    ),
    evidence: {
      run: best.run,
      climbM,
      climbIsGuess: best.run.elevationGainM === undefined,
      flatKm: Math.round(flatKm(best.run.distanceKm, climbM) * 10) / 10,
    },
    goalClimbM,
  }
}

/** The check for someone who already has a profile: their answers, or else their runs. */
export function profileGoalCheck(
  profile: Profile,
  runs: readonly Run[],
  today: string,
): RealityCheck {
  return profile.baseline.kind === 'unknown'
    ? goalCheck({ ...profile, runs, terrain: null, today }).check
    : realityCheck(profile)
}

export const GOAL_STATUS = {
  'within-reach': 'realistic',
  beyond: 'over-ambitious',
  'no-baseline': 'unchecked',
} as const

/** A pace today's fitness supports, or null when there is nothing to suggest. */
export function suggestedPace(check: RealityCheck): number | null {
  if (check.status !== 'beyond') return null
  const step = SUGGESTED_PACE_STEP
  // Minus a hair, so 5:15.0000001 doesn't become 5:20.
  const pace = Math.ceil(check.predicted.paceSecPerKm / step - 1e-6) * step
  return pace >= PROFILE_LIMITS.fastestPaceSecPerKm && pace <= PROFILE_LIMITS.slowestPaceSecPerKm
    ? pace
    : null
}
