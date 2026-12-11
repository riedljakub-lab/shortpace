import { labelOf, SESSION_LABELS, type LabelId } from '../config/runTypes'
import { addDays, mondayOf } from './dates'
import type { Run } from './types'

/** 0 nothing, 1–4 how much, 'm' a planned run that didn't happen, 'f' still ahead. */
export type HeatValue = 0 | 1 | 2 | 3 | 4 | 'm' | 'f'

export interface HeatDay {
  date: string
  value: HeatValue
  /** What was run: the longest run's session, or for a squad the one most of them ran. */
  tag?: LabelId
}

export const HEAT_WEEKS = 12

type HeatRun = Pick<Run, 'date' | 'durationSec' | 'type' | 'distanceKm'> &
  Partial<Pick<Run, 'focus'>>

/** The last `weeks` weeks, Monday to Sunday, oldest first. This week is the last one. */
function grid(
  today: string,
  weeks: number,
  valueOf: (date: string) => HeatValue,
  tagOf: (date: string) => LabelId | undefined,
): HeatDay[][] {
  const start = addDays(mondayOf(today), (1 - weeks) * 7)
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = addDays(start, w * 7 + d)
      if (date > today) return { date, value: 'f' as const }
      const tag = tagOf(date)
      return tag ? { date, value: valueOf(date), tag } : { date, value: valueOf(date) }
    }),
  )
}

/** The session most of these runs were; a tie goes to the harder one, as listed last. */
function mostRun(runs: readonly HeatRun[]): LabelId | undefined {
  const counts = new Map<LabelId, number>()
  for (const r of runs) counts.set(labelOf(r), (counts.get(labelOf(r)) ?? 0) + 1)
  let best: LabelId | undefined
  for (const { id } of SESSION_LABELS) {
    if ((counts.get(id) ?? 0) >= (best ? (counts.get(best) ?? 0) : 1)) best = id
  }
  return best
}

/** One runner: under 30 min, under an hour, an hour or more; a long run or race is darkest. */
export function heatmapWeeks(
  runs: readonly HeatRun[],
  today: string,
  planned: ReadonlySet<string> = new Set(),
  weeks = HEAT_WEEKS,
): HeatDay[][] {
  const on = (date: string) => runs.filter((r) => r.date === date)
  return grid(
    today,
    weeks,
    (date) => {
      const day = on(date)
      if (!day.length) return planned.has(date) && date < today ? 'm' : 0
      if (day.some((r) => r.type === 'long' || r.type === 'race')) return 4
      const min = day.reduce((sum, r) => sum + r.durationSec, 0) / 60
      return min >= 60 ? 3 : min >= 30 ? 2 : 1
    },
    (date) => {
      const longest = on(date).reduce<HeatRun | null>(
        (best, r) => (!best || r.distanceKm > best.distanceKm ? r : best),
        null,
      )
      return longest ? labelOf(longest) : undefined
    },
  )
}

/**
 * A squad: darker when more of the runners ran. Vermilion when the day went badly: runners were
 * due and fewer than half of them ran.
 */
export function squadHeatmap(
  runners: readonly { runs: readonly HeatRun[]; planned: ReadonlySet<string> }[],
  today: string,
  weeks = HEAT_WEEKS,
): HeatDay[][] {
  const ranOn = runners.map((r) => new Set(r.runs.map((run) => run.date)))
  return grid(
    today,
    weeks,
    (date) => {
      const ran = ranOn.filter((days) => days.has(date)).length
      const due = runners.filter((r) => r.planned.has(date))
      const dueRan = due.filter((r) => ranOn[runners.indexOf(r)]?.has(date)).length
      if (date < today && due.length && dueRan * 2 < due.length) return 'm'
      return ran ? (Math.ceil((ran / runners.length) * 4) as 1 | 2 | 3 | 4) : 0
    },
    (date) => mostRun(runners.flatMap((r) => r.runs.filter((run) => run.date === date))),
  )
}
