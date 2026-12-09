// What a coach should notice about a runner. Pure: the numbers come from config.
import { COACH_DASHBOARD as C } from '../config/coachDashboard'
import { addDays, mondayOf } from './dates'
import { checkSpike, restDayAdvice, type RestAdvice } from './guard'
import { longestRecentKm } from './history'
import { generateWeekPlan, type SessionKind, type WeekPlan } from './plan'
import type { Profile, Run } from './types'

export type Attention =
  | { kind: 'missed'; missed: number; planned: number }
  | { kind: 'jump'; date: string; km: number; overPct: number; longestKm: number }
  | { kind: 'tired'; runs: RestAdvice['toughEasyRuns'] }

export interface RunnerOverview {
  /** Days, not runs: two runs on one day are still one planned session. */
  thisWeek: { done: number; planned: number; km: number }
  /** Oldest first; the last one is this week. */
  weeks: { monday: string; km: number }[]
  attention: Attention[]
}

export interface OverviewInput {
  profile: Profile
  runs: readonly Run[]
  /** Stored weeks. A week that was never stored is generated, as the runner's app would. */
  weeks: readonly WeekPlan[]
  /** The day this coach became their coach. */
  coachedSince: string
  today: string
}

const RUN_SESSIONS: ReadonlySet<SessionKind> = new Set(['easy', 'long', 'quality'])

export function runnerOverview(input: OverviewInput): RunnerOverview {
  const { profile, weeks, coachedSince, today } = input
  const runs = input.runs.filter((r) => r.date <= today)
  const monday = mondayOf(today)
  const between = (from: string, to: string) => runs.filter((r) => r.date >= from && r.date <= to)
  const km = (list: readonly Run[]) => list.reduce((sum, r) => sum + r.distanceKm, 0)
  const runDays = (from: string, to: string) => new Set(between(from, to).map((r) => r.date)).size

  /** Planned run days from `from` to `to` (both included). */
  const plannedDays = (from: string, to: string) => {
    let count = 0
    for (let m = mondayOf(from); m <= to; m = addDays(m, 7)) {
      const week =
        weeks.find((w) => w.startDate === m) ??
        generateWeekPlan({
          profile,
          weekOf: m,
          longestRecentKm: longestRecentKm({ profile, runs, onDate: m }),
        })
      count += week.days.filter(
        (d) => d.date >= from && d.date <= to && RUN_SESSIONS.has(d.session.kind),
      ).length
    }
    return count
  }

  const attention: Attention[] = []

  // Full days only: today isn't over, and neither was the day the coaching or the plan began.
  const yesterday = addDays(today, -1)
  const from = [
    addDays(today, -C.missed.windowDays),
    addDays(coachedSince, 1),
    addDays(profile.classChosenOn, 1),
  ].reduce((a, b) => (a > b ? a : b))
  const planned = plannedDays(from, yesterday)
  // Counted, not matched day by day: moving Tuesday's run to Wednesday is fine.
  const missed = planned - runDays(from, yesterday)
  if (missed >= C.missed.count) attention.push({ kind: 'missed', missed, planned })

  let jump: Extract<Attention, { kind: 'jump' }> | undefined
  for (const r of between(addDays(today, 1 - C.jumpDays), today)) {
    const check = checkSpike(r.distanceKm, longestRecentKm({ profile, runs, onDate: r.date }))
    if (check.status !== 'spike' || (jump && jump.overPct >= check.overPct)) continue
    const { overPct, longestKm } = check
    jump = { kind: 'jump', date: r.date, km: r.distanceKm, overPct, longestKm }
  }
  if (jump) attention.push(jump)

  const tired = restDayAdvice(runs, today)
  if (tired) attention.push({ kind: 'tired', runs: tired.toughEasyRuns })

  return {
    thisWeek: {
      done: runDays(monday, today),
      planned: plannedDays(monday, addDays(monday, 6)),
      km: km(between(monday, today)),
    },
    weeks: Array.from({ length: C.trendWeeks }, (_, i) => {
      const start = addDays(monday, (i + 1 - C.trendWeeks) * 7)
      return { monday: start, km: km(between(start, addDays(start, 6))) }
    }),
    attention,
  }
}

/** The whole squad this week: run days done and planned, and km, summed over every runner. */
export function squadWeek(overviews: readonly RunnerOverview[]) {
  const sum = (pick: (o: RunnerOverview) => number) => overviews.reduce((s, o) => s + pick(o), 0)
  return {
    done: sum((o) => o.thisWeek.done),
    planned: sum((o) => o.thisWeek.planned),
    km: Math.round(sum((o) => o.thisWeek.km) * 10) / 10,
    needYou: overviews.filter((o) => o.attention.length > 0).length,
  }
}
