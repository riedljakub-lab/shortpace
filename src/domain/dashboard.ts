// Data shaping for the dashboard charts. Pure functions: runs in, chart rows out.
import { distanceClass } from '../config/distances'
import { recordGhostTime } from '../config/records'
import {
  labelOf,
  SESSION_LABELS,
  type LabelId,
  type RunFocus,
  type RunType,
} from '../config/runTypes'
import { addDays, daysBetween, formatShortDate, mondayOf } from './dates'
import { effortKm, flatKm } from './elevation'
import { goalCheck } from './goalCheck'
import { checkSpike } from './guard'
import { longestRecentKm } from './history'
import { baselineEstimate, bestEstimate } from './levels'
import { paceFromTime } from './pace'
import { bucketStart, periodEnd, periodStarts, type Bucket, type Period } from './range'
import type { Profile, Run } from './types'

const pace = (r: Run) => paceFromTime(r.durationSec, r.distanceKm)
export type PaceOf = (run: Run) => number

/**
 * The pace to hold against the goal: climbing counts as extra distance. Where the goal check took
 * your race to be as hilly as your runs, the pace is turned back into those hills, so both agree.
 * Unknown climbing: the plain pace.
 */
export function comparablePace(profile: Profile, runs: readonly Run[], today: string): PaceOf {
  const kmOf = effortKm(runs)
  const { km } = distanceClass(profile.distanceClass)
  const goalClimbM =
    profile.baseline.kind === 'unknown'
      ? goalCheck({ ...profile, runs, terrain: null, today }).goalClimbM
      : 0
  const perKm = flatKm(km, goalClimbM) / km
  return (r) => {
    const climbM = r.elevationGainM
    // Unknown, or too much to be true.
    if (climbM === undefined || (climbM > 0 && kmOf(r) === r.distanceKm)) return pace(r)
    return paceFromTime(r.durationSec, kmOf(r)) * perKm
  }
}
const oldestFirst = (runs: readonly Run[]) =>
  [...runs].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
const avg = (values: number[]) =>
  values.length ? values.reduce((s, v) => s + v, 0) / values.length : null
/** Short date without the weekday: "20 Nov". */
const dayMonth = (iso: string) => formatShortDate(iso).split(' ').slice(1).join(' ')
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "Nov 2026". */
const monthYear = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1] ?? ''} ${iso.slice(0, 4)}`

export interface PacePoint {
  runId: string
  date: string
  label: string
  type: RunType
  focus?: RunFocus
  /** What the watch said. */
  paceSec: number
  /** Adjusted for climbing: what is compared with the goal. */
  effortPaceSec: number
  /** Seconds per km slower than goal (negative = faster than goal). */
  gapSec: number
  /** Average gap of this run and the 4 before it (smooths out easy vs hard days). */
  rollingGapSec: number
  /** Runs behind this point: 1 for a run, more for a week or month. */
  runs: number
  /** Set when the point is a week's or month's average. */
  period?: 'week' | 'month'
}

/** One point per run, oldest first, the most recent `limit` runs. */
export function pacePoints(
  runs: readonly Run[],
  goalSecPerKm: number,
  limit = 30,
  paceOf: PaceOf = pace,
): PacePoint[] {
  const sorted = oldestFirst(runs)
  const gaps = sorted.map((r) => paceOf(r) - goalSecPerKm)
  return sorted
    .map((r, i) => {
      const window = gaps.slice(Math.max(0, i - 4), i + 1)
      return {
        runId: r.id,
        date: r.date,
        label: dayMonth(r.date),
        type: r.type,
        focus: r.focus,
        paceSec: Math.round(pace(r)),
        effortPaceSec: Math.round(paceOf(r)),
        gapSec: Math.round(gaps[i] ?? 0),
        rollingGapSec: Math.round(avg(window) ?? 0),
        runs: 1,
      }
    })
    .slice(-limit)
}

/**
 * Long ranges: one point per week or month, the average of its runs. The type shown is the one
 * run most often that period.
 */
export function bucketPacePoints(points: readonly PacePoint[], bucket: Bucket): PacePoint[] {
  if (bucket === 'run') return [...points]
  const groups = new Map<string, PacePoint[]>()
  for (const p of points) {
    const key = bucketStart(p.date, bucket)
    groups.set(key, [...(groups.get(key) ?? []), p])
  }
  const mean = (list: PacePoint[], f: (p: PacePoint) => number) => Math.round(avg(list.map(f)) ?? 0)
  return [...groups].map(([start, list]) => {
    const counts = new Map<RunType, number>()
    for (const p of list) counts.set(p.type, (counts.get(p.type) ?? 0) + 1)
    const type = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'easy'
    return {
      runId: start,
      date: start,
      label: bucket === 'week' ? dayMonth(start) : monthYear(start),
      type,
      paceSec: mean(list, (p) => p.paceSec),
      effortPaceSec: mean(list, (p) => p.effortPaceSec),
      gapSec: mean(list, (p) => p.gapSec),
      rollingGapSec: mean(list, (p) => p.rollingGapSec),
      runs: list.length,
      period: bucket,
    }
  })
}

export interface RangeChange {
  /** Average gap of your first runs in the range. */
  startSec: number
  /** Average gap of your last runs in the range. */
  endSec: number
  /** Negative = you got closer to goal over the range. */
  changeSec: number
  /** Runs in each average: 5, or half the runs when there are fewer than 10. */
  runsEach: number
}

/** How the gap moved over the range: the first runs in it against the last ones. */
export function rangeChange(
  runs: readonly Run[],
  goalSecPerKm: number,
  paceOf: PaceOf = pace,
): RangeChange | null {
  const gaps = oldestFirst(runs).map((r) => paceOf(r) - goalSecPerKm)
  const each = Math.min(5, Math.floor(gaps.length / 2))
  if (each < 1) return null
  const startSec = Math.round(avg(gaps.slice(0, each)) ?? 0)
  const endSec = Math.round(avg(gaps.slice(-each)) ?? 0)
  return { startSec, endSec, changeSec: endSec - startSec, runsEach: each }
}

export interface GapSummary {
  /** Average gap of your last 5 runs (s/km; positive = slower than goal). */
  currentSec: number
  /** Change vs the 5 runs before (negative = you got closer to goal). Null without enough runs. */
  changeSec: number | null
}

export function gapSummary(
  runs: readonly Run[],
  goalSecPerKm: number,
  paceOf: PaceOf = pace,
): GapSummary | null {
  const gaps = oldestFirst(runs).map((r) => paceOf(r) - goalSecPerKm)
  const last = avg(gaps.slice(-5))
  if (last === null) return null
  const before = gaps.length >= 10 ? avg(gaps.slice(-10, -5)) : null
  return {
    currentSec: Math.round(last),
    changeSec: before === null ? null : Math.round(last - before),
  }
}

export interface TypeGap {
  type: LabelId
  label: string
  runs: number
  avgGapSec: number
}

/** Average gap to goal per run type, in the app's run-type order. Types you haven't run are left out. */
export function gapByType(
  runs: readonly Run[],
  goalSecPerKm: number,
  paceOf: PaceOf = pace,
): TypeGap[] {
  return SESSION_LABELS.flatMap((t) => {
    const ofType = runs.filter((r) => labelOf(r) === t.id)
    const gap = avg(ofType.map((r) => paceOf(r) - goalSecPerKm))
    return gap === null
      ? []
      : [{ type: t.id, label: t.name, runs: ofType.length, avgGapSec: Math.round(gap) }]
  })
}

export interface KmGap {
  km: number
  label: string
  runs: number
  avgGapSec: number
}

/** Average gap per kilometre of the run (km 1, km 2, ...), from runs that have splits. */
export function gapByKm(runs: readonly Run[], goalSecPerKm: number): KmGap[] {
  const withSplits = runs.filter((r) => r.splitsSecPerKm?.length)
  const longest = Math.max(0, ...withSplits.map((r) => r.splitsSecPerKm?.length ?? 0))
  return Array.from({ length: longest }, (_, i) => {
    const splits = withSplits.flatMap((r) => {
      const s = r.splitsSecPerKm?.[i]
      return s === undefined ? [] : [s]
    })
    return {
      km: i + 1,
      label: `km ${i + 1}`,
      runs: splits.length,
      avgGapSec: Math.round((avg(splits) ?? goalSecPerKm) - goalSecPerKm),
    }
  })
}

export interface WeekKm {
  /** First day of the week, or of the month when `month` is set. */
  weekStart: string
  label: string
  km: number
  month?: true
  year?: true
}

/** First day of the last `weeks` weeks (Mon–Sun) up to today. */
const weeksBack = (today: string, weeks: number) => addDays(mondayOf(today), -7 * (weeks - 1))

/** Total km per week (Mon–Sun), calendar month or year from `start` to today, empty ones too. */
export function kmByPeriod(
  runs: readonly Run[],
  start: string,
  today: string,
  unit: Period,
): WeekKm[] {
  return periodStarts(start, today, unit).map((weekStart) => {
    const end = periodEnd(weekStart, unit)
    const km = runs
      .filter((r) => r.date >= weekStart && r.date <= end && r.date <= today)
      .reduce((sum, r) => sum + r.distanceKm, 0)
    return {
      weekStart,
      label:
        unit === 'week'
          ? dayMonth(weekStart)
          : unit === 'year'
            ? weekStart.slice(0, 4)
            : monthYear(weekStart),
      km: Math.round(km * 10) / 10,
      ...(unit === 'month' ? { month: true as const } : {}),
      ...(unit === 'year' ? { year: true as const } : {}),
    }
  })
}

/** Total km per week (Mon–Sun) for the last `weeks` weeks, including empty weeks. */
export function weeklyKm(runs: readonly Run[], today: string, weeks = 12): WeekKm[] {
  return kmByPeriod(runs, weeksBack(today, weeks), today, 'week')
}

export interface WeekLongest {
  weekStart: string
  label: string
  month?: true
  /** Longest run that week, or null if you didn't run. */
  longestKm: number | null
  /** Spike limit at the start of the week (+10% on the previous 30 days). Null = fresh start. */
  limitKm: number | null
  /** At least one run that week was a big jump (checked on its own day). */
  bigJump: boolean
}

export function longestVsLimit(
  profile: Profile | null,
  runs: readonly Run[],
  today: string,
  weeks = 12,
): WeekLongest[] {
  return longestByPeriod(profile, runs, weeksBack(today, weeks), today, 'week')
}

/** Longest run per week or month from `start`, against the spike limit at its start. */
export function longestByPeriod(
  profile: Profile | null,
  runs: readonly Run[],
  start: string,
  today: string,
  unit: 'week' | 'month',
): WeekLongest[] {
  return kmByPeriod(runs, start, today, unit).map(({ weekStart, label, month }) => {
    const end = periodEnd(weekStart, unit)
    const inWeek = runs.filter((r) => r.date >= weekStart && r.date <= end && r.date <= today)
    const recent = longestRecentKm({ profile, runs, onDate: weekStart })
    const bigJump = inWeek.some(
      (r) =>
        checkSpike(r.distanceKm, longestRecentKm({ profile, runs, onDate: r.date })).status ===
        'spike',
    )
    return {
      weekStart,
      label,
      longestKm: inWeek.length ? Math.max(...inWeek.map((r) => r.distanceKm)) : null,
      limitKm: recent > 0 ? Math.round(recent * 1.1 * 10) / 10 : null,
      bigJump,
      ...(month ? { month } : {}),
    }
  })
}

export interface GhostGap {
  distanceLabel: string
  ghostSec: number
  yourSec: number
  /** false: no run long enough in the period, so it comes from the starting time. */
  fromRuns: boolean
  /** Where you'd be when the ghost crosses the line. */
  yourKmAtGhostFinish: number
  behindKm: number
}

/**
 * The Record Ghost: when the national-record pace crosses the finish line, how far
 * along would you be at your current estimated pace? (Reference only, never a name.)
 */
export function ghostGap(
  profile: Profile,
  runs: readonly Run[],
  today: string,
  /** Estimate from runs since this day: the last 90 days unless a range says otherwise. */
  from: string = addDays(today, -89),
): GhostGap | null {
  const cls = distanceClass(profile.distanceClass)
  const recent = runs.filter((r) => r.date >= from && r.date <= today)
  const kmOf = effortKm(runs)
  const fromRecent = bestEstimate(recent, cls.km, kmOf)
  const yourSec = fromRecent ?? baselineEstimate(profile, runs, kmOf)
  if (!yourSec) return null
  const ghostSec = recordGhostTime(profile.sex, profile.distanceClass)
  const yourKmAtGhostFinish = Math.min(cls.km, (cls.km * ghostSec) / yourSec)
  return {
    distanceLabel: cls.label,
    ghostSec,
    yourSec,
    fromRuns: !!fromRecent,
    yourKmAtGhostFinish: Math.round(yourKmAtGhostFinish * 10) / 10,
    behindKm: Math.round((cls.km - yourKmAtGhostFinish) * 10) / 10,
  }
}

export type RegressReason = 'high-effort' | 'fewer-runs' | 'more-km' | 'unclear'

/**
 * Likely reasons why easy runs got slower, so regress is shown honestly:
 * often you're tired, not slower. Looks at the last 2–4 weeks vs the 4 weeks before.
 */
export function regressReasons(runs: readonly Run[], today: string): RegressReason[] {
  const between = (from: number, to: number) =>
    runs.filter((r) => r.date >= addDays(today, -from) && r.date <= addDays(today, -to))
  const recent = between(27, 0)
  const before = between(55, 28)
  const reasons: RegressReason[] = []

  const recentEffort = avg(
    between(13, 0)
      .filter((r) => r.type === 'easy')
      .map((r) => r.effort),
  )
  const beforeEffort = avg(before.filter((r) => r.type === 'easy').map((r) => r.effort))
  if (
    recentEffort !== null &&
    (recentEffort >= 7 || (beforeEffort !== null && recentEffort >= beforeEffort + 1.5))
  ) {
    reasons.push('high-effort')
  }
  if (before.length >= 4 && recent.length < before.length * 0.7) reasons.push('fewer-runs')
  // Weekly km: last 2 weeks vs the weeks before. Only count weeks that have history,
  // so a short log doesn't make normal running look like "more than usual".
  const km = (list: Run[]) => list.reduce((sum, r) => sum + r.distanceKm, 0)
  const firstRun = oldestFirst(runs)[0]?.date
  const beforeStart = firstRun && firstRun > addDays(today, -55) ? firstRun : addDays(today, -55)
  const beforeWeeks = Math.min(
    4,
    Math.max(1, (daysBetween(beforeStart, addDays(today, -28)) + 1) / 7),
  )
  const recentWeekly = km(between(13, 0)) / 2
  const beforeWeekly = km(before) / beforeWeeks
  if (beforeWeekly > 0 && recentWeekly > beforeWeekly * 1.3) reasons.push('more-km')
  return reasons.length ? reasons : ['unclear']
}

export const REGRESS_REASON_TEXT: Record<RegressReason, string> = {
  'high-effort':
    'Your Zone 2 runs have felt hard lately. That usually means tired, not slower. A couple of truly easy days or an extra rest day often brings the pace back.',
  'fewer-runs':
    'You’ve run less often than before. Fitness dips a little after a quieter spell and comes back quickly with consistency.',
  'more-km':
    'You’ve run more kilometres than usual lately. Tired legs are slower legs for a while; that’s normal while your body adapts.',
  unclear:
    'No clear pattern in your log. Heat, sleep, stress or a cold can all slow Zone 2 runs for a few weeks.',
}
