import { addDays, mondayOf } from './dates'
import type { Run } from './types'

export interface HeatDay {
  date: string
  /** 0 nothing, 1 under 30 min, 2 under an hour, 3 an hour or more, 4 a long run or race. */
  level: 0 | 1 | 2 | 3 | 4
  future: boolean
}

export const HEAT_WEEKS = 16

/** The last `weeks` weeks, Monday to Sunday, oldest first. This week is the last one. */
export function heatmapWeeks(
  runs: readonly Pick<Run, 'date' | 'durationSec' | 'type'>[],
  today: string,
  weeks = HEAT_WEEKS,
): HeatDay[][] {
  const start = addDays(mondayOf(today), (1 - weeks) * 7)
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d): HeatDay => {
      const date = addDays(start, w * 7 + d)
      const day = runs.filter((r) => r.date === date)
      const min = day.reduce((sum, r) => sum + r.durationSec, 0) / 60
      const big = day.some((r) => r.type === 'long' || r.type === 'race')
      const level = !day.length ? 0 : big ? 4 : min >= 60 ? 3 : min >= 30 ? 2 : 1
      return { date, level, future: date > today }
    }),
  )
}
