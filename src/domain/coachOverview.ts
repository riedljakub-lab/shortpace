// What a coach should notice about a runner. Pure: the numbers come from config.
import { COACH_DASHBOARD as C } from '../config/coachDashboard'
import { effortOf5 } from '../config/runTypes'
import { addDays, mondayOf } from './dates'
import { checkSpike, restDayAdvice, type RestAdvice } from './guard'
import { longestRecentKm } from './history'
import { generateWeekPlan, type WeekPlan } from './plan'
import { RUN_SESSIONS } from './dayState'
import type { Profile, Run } from './types'

export type Attention =
  | { kind: 'missed'; missed: number; planned: number }
  | { kind: 'jump'; date: string; km: number; overPct: number; longestKm: number }
  | { kind: 'tired'; runs: RestAdvice['toughEasyRuns'] }

/** One day of last week or this week: km run, by how hard, and what the plan asked for. */
export interface DayLoad {
  date: string
  easy: number
  long: number
  hard: number
  /** Km the plan asks for; 0 when the session only has a time. */
  planned: number
  /** The plan has a run that day. */
  due: boolean
  /** Runs logged that day. */
  runs: number
  /** Runners the plan had running that day (0 or 1 for one runner). */
  dueRuns: number
}

export interface RunnerOverview {
  /** Days, not runs: two runs on one day are still one planned session. */
  thisWeek: { done: number; planned: number; km: number }
  /** 14 days: Monday of last week to Sunday of this week. */
  days: DayLoad[]
  /** Effort (of 5) of each of this week's runs. */
  efforts: number[]
  /** The longest run of this week. */
  longest: { date: string; km: number; type: Run['type'] } | null
  /** The latest run at all. */
  lastRun: string | null
  /** The last four full weeks (or since the coaching began): planned run days and how many ran. */
  kept: { done: number; planned: number }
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

export function runnerOverview(input: OverviewInput): RunnerOverview {
  const { profile, weeks, coachedSince, today } = input
  const runs = input.runs.filter((r) => r.date <= today)
  const monday = mondayOf(today)
  const between = (from: string, to: string) => runs.filter((r) => r.date >= from && r.date <= to)
  const km = (list: readonly Run[]) => list.reduce((sum, r) => sum + r.distanceKm, 0)
  const runDays = (from: string, to: string) => new Set(between(from, to).map((r) => r.date)).size

  const weekOf = (monday: string) =>
    weeks.find((w) => w.startDate === monday) ??
    generateWeekPlan({
      profile,
      weekOf: monday,
      longestRecentKm: longestRecentKm({ profile, runs, onDate: monday }),
    })

  /** Planned run days from `from` to `to` (both included). */
  const plannedDays = (from: string, to: string) => {
    let count = 0
    for (let m = mondayOf(from); m <= to; m = addDays(m, 7)) {
      count += weekOf(m).days.filter(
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

  const keptFrom = [
    addDays(today, -C.keptDays),
    addDays(coachedSince, 1),
    addDays(profile.classChosenOn, 1),
  ].reduce((a, b) => (a > b ? a : b))
  const keptPlanned = keptFrom > yesterday ? 0 : plannedDays(keptFrom, yesterday)
  const kept = {
    planned: keptPlanned,
    // Extra days don't make up for more than the plan asked.
    done: Math.min(keptPlanned, keptFrom > yesterday ? 0 : runDays(keptFrom, yesterday)),
  }

  const lastMonday = addDays(monday, -7)
  const sessions = [...weekOf(lastMonday).days, ...weekOf(monday).days]
  const days = Array.from({ length: 14 }, (_, i): DayLoad => {
    const date = addDays(lastMonday, i)
    const on = between(date, date)
    const day = sessions.find((d) => d.date === date)
    const due = !!day && !day.free && RUN_SESSIONS.has(day.session.kind)
    return {
      date,
      easy: km(on.filter((r) => r.type === 'easy')),
      long: km(on.filter((r) => r.type === 'long')),
      hard: km(on.filter((r) => r.type === 'fast' || r.type === 'race')),
      planned: due ? (day.session.targetKm ?? 0) : 0,
      due,
      runs: on.length,
      dueRuns: due ? 1 : 0,
    }
  })
  const week = between(monday, today)
  const longest = week.reduce<Run | null>(
    (best, r) => (!best || r.distanceKm > best.distanceKm ? r : best),
    null,
  )

  return {
    thisWeek: {
      done: runDays(monday, today),
      planned: plannedDays(monday, addDays(monday, 6)),
      km: km(week),
    },
    days,
    efforts: week.map((r) => effortOf5(r.effort)),
    longest: longest && { date: longest.date, km: longest.distanceKm, type: longest.type },
    lastRun: runs.reduce<string | null>((a, r) => (a === null || r.date > a ? r.date : a), null),
    kept,
    attention,
  }
}

/** Worst first: the lowest share of the plan kept. No plan to keep yet comes last. */
export function byPlanKept(a: Pick<RunnerOverview, 'kept'>, b: Pick<RunnerOverview, 'kept'>) {
  const share = ({ kept }: Pick<RunnerOverview, 'kept'>) =>
    kept.planned ? kept.done / kept.planned : 2
  return share(a) - share(b)
}

const ran = (d: DayLoad) => d.easy + d.long + d.hard
const round1 = (n: number) => Math.round(n * 10) / 10

/** The whole squad this week: run days, km, plan kept and effort, summed over every runner. */
export function squadWeek(overviews: readonly RunnerOverview[], today: string) {
  const monday = mondayOf(today)
  const sum = (pick: (o: RunnerOverview) => number) => overviews.reduce((s, o) => s + pick(o), 0)
  const thisWeek = (o: RunnerOverview) => o.days.filter((d) => d.date >= monday)
  // Days already due: today counts once its run is in, not before.
  const due = overviews.flatMap((o) =>
    thisWeek(o).filter((d) => d.due && (d.date < today || (d.date === today && ran(d) > 0))),
  )
  const efforts = overviews.flatMap((o) => o.efforts)
  const days = overviews[0]?.days ?? []
  return {
    done: sum((o) => o.thisWeek.done),
    planned: sum((o) => o.thisWeek.planned),
    km: round1(sum((o) => o.thisWeek.km)),
    plannedKm: round1(sum((o) => thisWeek(o).reduce((s, d) => s + d.planned, 0))),
    onPlanPct: due.length
      ? Math.round((due.filter((d) => ran(d) > 0).length / due.length) * 100)
      : null,
    avgEffort: efforts.length ? round1(efforts.reduce((s, e) => s + e, 0) / efforts.length) : null,
    needYou: overviews.filter((o) => o.attention.length > 0).length,
    /** The squad added up, day by day. Days ahead hold the plan instead of runs. */
    days: days.map(({ date }, i): DayLoad => {
      const of = (pick: (d: DayLoad) => number) =>
        round1(sum((o) => (o.days[i] ? pick(o.days[i]) : 0)))
      const ahead = date > today
      return {
        date,
        easy: of((d) => d.easy),
        long: of((d) => d.long),
        hard: of((d) => d.hard),
        planned: ahead ? of((d) => d.planned) : 0,
        due: overviews.some((o) => o.days[i]?.due),
        runs: of((d) => d.runs),
        dueRuns: of((d) => d.dueRuns),
      }
    }),
  }
}
