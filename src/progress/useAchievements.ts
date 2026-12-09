import { useEffect, useMemo } from 'react'
import { weekPlanFor } from '../data/ledger'
import { badgeStats, badgeViews } from '../domain/badges'
import { todayIso } from '../domain/dates'
import { longestRecentKm } from '../domain/history'
import { progression } from '../domain/levels'
import type { WeekPlan } from '../domain/plan'
import { weekStatus } from '../domain/streak'
import { coinBalance } from '../domain/wallet'
import { useProfile } from '../profile/profileContext'
import { useRuns } from '../runs/runsContext'
import { useWallet } from '../wallet/walletContext'

/** Level, coins, streak and badges in one place. Keeps every badge the moment it is earned. */
export function useAchievements(weeks: readonly WeekPlan[]) {
  const { profile } = useProfile()
  const { runs } = useRuns()
  const { wallet, events, keptBadges, keepBadges } = useWallet()
  const today = todayIso()

  const result = useMemo(() => {
    if (!profile) return null
    const progress = progression(profile, runs, today, events)
    const week = weekPlanFor(weeks, {
      profile,
      weekOf: today,
      longestRecentKm: longestRecentKm({ profile, runs, onDate: today }),
    })
    const stats = badgeStats(profile, runs, progress.events, today)
    return {
      progress,
      balance: coinBalance(progress.coins, wallet),
      week: weekStatus({
        events: progress.events,
        week,
        runs,
        start: profile.classChosenOn,
        today,
      }),
      reached: badgeViews(stats, new Set())
        .filter((b) => b.earned)
        .map((b) => b.id),
      stats,
    }
  }, [profile, runs, events, wallet, weeks, today])

  const reachedKey = result?.reached.join() ?? ''
  useEffect(() => {
    if (reachedKey) keepBadges(reachedKey.split(','))
  }, [reachedKey, keepBadges])

  if (!result) return null
  const badges = badgeViews(result.stats, keptBadges)
  return {
    ...result,
    badges,
    earned: new Set(badges.filter((b) => b.earned).map((b) => b.id)),
    /** Changes when the server has paid: compare to know a reward has arrived. */
    events,
  }
}

export type Achievements = NonNullable<ReturnType<typeof useAchievements>>

/** What changed between two moments, for the reward after logging. */
export function gains(before: Achievements, after: Achievements) {
  return {
    xp: after.progress.xp - before.progress.xp,
    coins: after.balance - before.balance,
    badges: after.badges.filter((b) => b.earned && !before.earned.has(b.id)),
    levelUp: after.progress.level > before.progress.level ? after.progress.rung : null,
  }
}
