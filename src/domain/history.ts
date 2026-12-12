import { addDays, daysBetween } from './dates'
import type { Profile, Run } from './types'

export const RECENT_WINDOW_DAYS = 30

/**
 * Longest run in the 30 days BEFORE `onDate` (that day itself is not included).
 * The onboarding answer ("longest run in the last 30 days") counts while it's still recent,
 * so brand-new users without logged runs still get a sensible limit.
 */
export function longestRecentKm(input: {
  profile: Pick<Profile, 'longestRunKm30d' | 'classChosenOn'> | null
  runs: readonly Pick<Run, 'date' | 'distanceKm'>[]
  onDate: string
  windowDays?: number
}): number {
  const windowDays = input.windowDays ?? RECENT_WINDOW_DAYS
  const from = addDays(input.onDate, -windowDays)
  const fromRuns = input.runs
    .filter((r) => r.date >= from && r.date < input.onDate)
    .map((r) => r.distanceKm)
  const profile = input.profile
  // The onboarding answer describes the 30 days before onboarding, so it only counts
  // from the onboarding day until 30 days later (not for older, imported runs).
  const sinceOnboarding = profile ? daysBetween(profile.classChosenOn, input.onDate) : -1
  const fromProfile =
    profile && sinceOnboarding >= 0 && sinceOnboarding <= windowDays
      ? [profile.longestRunKm30d]
      : []
  return Math.max(0, ...fromRuns, ...fromProfile)
}

const LONG_ONES = [20, 30, 40]

/**
 * The distances someone runs most, for one-tap picks: the last 90 days, rounded to half a km, the
 * most frequent first. Fewer than `count` known: common ones fill in. The long ones are always
 * there too. Short to long.
 */
export function usualDistances(
  runs: readonly { date: string; distanceKm: number }[],
  today: string,
  count = 4,
): number[] {
  const from = addDays(today, -90)
  const tally = new Map<number, number>()
  for (const r of runs) {
    if (r.date < from || r.date > today) continue
    const km = Math.round(r.distanceKm * 2) / 2
    if (km > 0) tally.set(km, (tally.get(km) ?? 0) + 1)
  }
  const mine = [...tally].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([km]) => km)
  const picked = [...mine, ...[5, 10, 8, 15, 21.1].filter((k) => !mine.includes(k))]
  return [...new Set([...picked.slice(0, count), ...LONG_ONES])].sort((a, b) => a - b)
}
