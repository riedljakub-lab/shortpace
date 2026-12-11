import { addDays, mondayOf } from './dates'
import type { Run } from './types'

/** 0 nothing, 1–4 how much, 'm' a planned run that didn't happen, 'f' still ahead. */
export type HeatValue = 0 | 1 | 2 | 3 | 4 | 'm' | 'f'

export interface HeatDay {
  date: string
  value: HeatValue
}

export const HEAT_WEEKS = 12

type HeatRun = Pick<Run, 'date' | 'durationSec' | 'type'>

/** The last `weeks` weeks, Monday to Sunday, oldest first. This week is the last one. */
function grid(today: string, weeks: number, valueOf: (date: string) => HeatValue): HeatDay[][] {
  const start = addDays(mondayOf(today), (1 - weeks) * 7)
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = addDays(start, w * 7 + d)
      return { date, value: date > today ? ('f' as const) : valueOf(date) }
    }),
  )
}

/** One runner: under 30 min, under an hour, an hour or more; a long run or race is darkest. */
export function heatmapWeeks(
  runs: readonly HeatRun[],
  today: string,
  planned: ReadonlySet<string> = new Set(),
  weeks = HEAT_WEEKS,
): HeatDay[][] {
  return grid(today, weeks, (date) => {
    const day = runs.filter((r) => r.date === date)
    if (!day.length) return planned.has(date) && date < today ? 'm' : 0
    if (day.some((r) => r.type === 'long' || r.type === 'race')) return 4
    const min = day.reduce((sum, r) => sum + r.durationSec, 0) / 60
    return min >= 60 ? 3 : min >= 30 ? 2 : 1
  })
}

/** A squad: darker when more of the runners ran. Missed: someone was due and nobody ran. */
export function squadHeatmap(
  runners: readonly { runs: readonly HeatRun[]; planned: ReadonlySet<string> }[],
  today: string,
  weeks = HEAT_WEEKS,
): HeatDay[][] {
  const ranOn = runners.map((r) => new Set(r.runs.map((run) => run.date)))
  return grid(today, weeks, (date) => {
    const ran = ranOn.filter((days) => days.has(date)).length
    if (ran) return Math.ceil((ran / runners.length) * 4) as 1 | 2 | 3 | 4
    return date < today && runners.some((r) => r.planned.has(date)) ? 'm' : 0
  })
}
