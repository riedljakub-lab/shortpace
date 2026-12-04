// How close you are to your goal pace, for Home's main card. Uses the same measure as the
// Dashboard: the average of 5 runs, climbing-adjusted, against the goal.
import { comparablePace, type PaceOf } from './dashboard'
import type { Profile, Run } from './types'

/** Runs in each average. */
export const GOAL_PROGRESS_RUNS = 5
/** Fewer runs than this: no average yet. */
export const GOAL_PROGRESS_MIN_RUNS = 3

export interface GoalProgress {
  /** Average pace of your last 5 runs (s/km, climbing-adjusted). */
  paceSec: number
  /** Seconds per km slower than goal (≤ 0 = on goal pace). */
  gapSec: number
  /** Gap of your first 5 runs since you started. Null until there are 5 more runs after those. */
  startGapSec: number | null
  /** Share of the starting gap you've closed, 0–100. Null without a start, or if you started on goal pace. */
  closedPct: number | null
  /** Change against the 5 runs before (negative = closer). Null with fewer than 10 runs. */
  changeSec: number | null
  runsUsed: number
}

const avg = (values: number[]) => values.reduce((s, v) => s + v, 0) / values.length
const oldestFirst = (runs: readonly Run[]) =>
  [...runs].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))

export function goalProgress(
  profile: Profile,
  runs: readonly Run[],
  today: string,
  paceOf: PaceOf = comparablePace(profile, runs, today),
): GoalProgress | null {
  const goal = profile.goalPaceSecPerKm
  const all = oldestFirst(runs.filter((r) => r.date <= today))
  if (all.length < GOAL_PROGRESS_MIN_RUNS) return null
  const gaps = all.map((r) => paceOf(r) - goal)
  const last = gaps.slice(-GOAL_PROGRESS_RUNS)
  const gapSec = Math.round(avg(last))
  const before = gaps.length >= 2 * GOAL_PROGRESS_RUNS ? gaps.slice(-10, -5) : null

  // Where you started: your first runs since the plan began, once they no longer overlap "now".
  const sinceStart = all
    .map((r, i) => ({ r, gap: gaps[i] ?? 0 }))
    .filter(({ r }) => r.date >= profile.classChosenOn)
  const startGapSec =
    sinceStart.length >= 2 * GOAL_PROGRESS_RUNS
      ? Math.round(avg(sinceStart.slice(0, GOAL_PROGRESS_RUNS).map((x) => x.gap)))
      : null
  const closedPct =
    startGapSec !== null && startGapSec > 0
      ? Math.max(0, Math.min(100, Math.round(((startGapSec - gapSec) / startGapSec) * 100)))
      : null

  return {
    paceSec: Math.round(avg(last) + goal),
    gapSec,
    startGapSec,
    closedPct,
    changeSec: before ? Math.round(avg(last) - avg(before)) : null,
    runsUsed: last.length,
  }
}
