// Which badges you have earned and how far you are from the rest. Rules: config/badges.ts.
import { BADGES, type BadgeId, type BadgeRule } from '../config/badges'
import { PAYING_RUNS } from '../config/economy'
import type { EarningEvent } from './economy'
import { checkSpike } from './guard'
import { longestRecentKm } from './history'
import { formatKm } from './pace'
import { bestStreak } from './streak'
import type { Profile, Run } from './types'

export interface BadgeStats {
  runs: number
  /** Longest run that was not a big jump. */
  longestKm: number
  totalKm: number
  climbM: number
  weeks: number
  streak: number
  restDays: number
  easyRuns: Map<number, number>
}

export function badgeStats(
  profile: Profile,
  allRuns: readonly Run[],
  events: readonly EarningEvent[],
  today: string,
): BadgeStats {
  const runs = allRuns.filter(
    (r) => r.date >= profile.classChosenOn && r.date <= today && r.distanceKm >= PAYING_RUNS.minKm,
  )
  const safe = runs.filter(
    (r) =>
      checkSpike(r.distanceKm, longestRecentKm({ profile, runs: allRuns, onDate: r.date }))
        .status !== 'spike',
  )
  const easyRuns = new Map<number, number>()
  for (const b of BADGES) {
    if (b.rule.kind !== 'easy-runs') continue
    const max = b.rule.maxEffort
    easyRuns.set(max, runs.filter((r) => r.type === 'easy' && r.effort <= max).length)
  }
  return {
    runs: runs.length,
    longestKm: Math.max(0, ...safe.map((r) => r.distanceKm)),
    totalKm: runs.reduce((s, r) => s + r.distanceKm, 0),
    climbM: runs.reduce((s, r) => s + (r.elevationGainM ?? 0), 0),
    weeks: events.filter((e) => e.kind === 'week-complete').length,
    streak: bestStreak(events),
    restDays: events.filter((e) => e.kind === 'rest-day').length,
    easyRuns,
  }
}

/** Where you are, what it needs, and how to say it. */
function measure(rule: BadgeRule, s: BadgeStats): { have: number; need: number; unit: string } {
  switch (rule.kind) {
    case 'runs':
      return { have: s.runs, need: rule.count, unit: 'runs' }
    case 'longest':
      return { have: s.longestKm, need: rule.km, unit: 'km longest run' }
    case 'total-km':
      return { have: s.totalKm, need: rule.km, unit: 'km' }
    case 'climb':
      return { have: s.climbM, need: rule.m, unit: 'm' }
    case 'weeks':
      return { have: s.weeks, need: rule.count, unit: 'complete weeks' }
    case 'streak':
      return { have: s.streak, need: rule.weeks, unit: 'weeks in a row' }
    case 'rest-days':
      return { have: s.restDays, need: rule.count, unit: 'rest days' }
    case 'easy-runs':
      return { have: s.easyRuns.get(rule.maxEffort) ?? 0, need: rule.count, unit: 'Zone 2 runs' }
  }
}

export interface BadgeView {
  id: BadgeId
  name: string
  about: string
  earned: boolean
  /** "62 of 100 km". */
  progress: string
}

/** Earned = reached now, or kept from before (a badge is never taken away). */
export function badgeViews(stats: BadgeStats, kept: ReadonlySet<string>): BadgeView[] {
  return BADGES.map((b) => {
    const { have, need, unit } = measure(b.rule, stats)
    const shown = Math.min(Math.floor(have * 10 + 1e-9) / 10, need)
    return {
      id: b.id,
      name: b.name,
      about: b.about,
      earned: kept.has(b.id) || have >= need - 1e-9,
      progress: `${formatKm(shown)} of ${formatKm(need)} ${unit}`,
    }
  })
}
