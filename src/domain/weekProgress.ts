import type { WeekPlan } from './plan'
import type { Run } from './types'

export type DayState = 'done' | 'today' | 'planned' | 'rest' | 'missed'

export interface DayProgress {
  date: string
  /** Planned km, or null on rest days and runs planned by time only. */
  plannedKm: number | null
  /** Km logged that day (rest days too). */
  doneKm: number
  state: DayState
}

export interface WeekProgress {
  days: DayProgress[]
  doneKm: number
  plannedKm: number
  /** Days with a run planned, and how many of them have a run logged. */
  plannedRuns: number
  doneRuns: number
  /** 0-6, or -1 when today is not in this week. */
  todayIndex: number
}

const round1 = (km: number) => Math.round(km * 10) / 10

/**
 * This week day by day: what was planned, what was run. A planned day in the past with no run
 * is "missed"; a run on a rest day still counts as done. Runs are matched by day, not by session.
 */
export function weekProgress(plan: WeekPlan, runs: readonly Run[], today: string): WeekProgress {
  const kmOn = new Map<string, number>()
  for (const r of runs) kmOn.set(r.date, (kmOn.get(r.date) ?? 0) + r.distanceKm)

  const days = plan.days.map((d): DayProgress => {
    const rest = d.free === true || d.session.kind === 'rest'
    const doneKm = round1(kmOn.get(d.date) ?? 0)
    const ran = doneKm > 0
    const state: DayState =
      ran && d.date <= today
        ? 'done'
        : d.date === today
          ? 'today'
          : rest
            ? 'rest'
            : d.date < today
              ? 'missed'
              : 'planned'
    return { date: d.date, plannedKm: rest ? null : (d.session.targetKm ?? null), doneKm, state }
  })

  const planned = plan.days.filter((d) => !(d.free === true || d.session.kind === 'rest'))
  return {
    days,
    doneKm: round1(days.reduce((s, d) => s + d.doneKm, 0)),
    plannedKm: round1(days.reduce((s, d) => s + (d.plannedKm ?? 0), 0)),
    plannedRuns: planned.length,
    doneRuns: planned.filter((d) => (kmOn.get(d.date) ?? 0) > 0).length,
    todayIndex: plan.days.findIndex((d) => d.date === today),
  }
}
