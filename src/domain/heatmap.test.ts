import { describe, expect, it } from 'vitest'
import { heatmapWeeks, squadHeatmap } from './heatmap'

const run = (date: string, min: number, type: 'easy' | 'long' = 'easy') => ({
  date,
  durationSec: min * 60,
  type,
})
// A Wednesday.
const today = '2026-12-09'

describe('heatmapWeeks', () => {
  const weeks = heatmapWeeks(
    [
      run('2026-12-07', 20),
      run('2026-12-08', 20),
      run('2026-12-08', 20),
      run('2026-11-30', 25, 'long'),
    ],
    today,
    new Set(['2026-12-01', '2026-12-09', '2026-12-10']),
    2,
  )

  it('runs Monday to Sunday and ends with this week', () => {
    expect(weeks).toHaveLength(2)
    expect(weeks[0]?.[0]?.date).toBe('2026-11-30')
    expect(weeks[1]?.[6]?.date).toBe('2026-12-13')
  })

  it('grades a day by its minutes, adding runs up; a long run is the darkest', () => {
    expect(weeks[1]?.slice(0, 2).map((d) => d.value)).toEqual([1, 2])
    expect(weeks[0]?.[0]?.value).toBe(4)
  })

  it('marks a past planned day with no run as missed, but not today or later', () => {
    expect(weeks[0]?.[1]?.value).toBe('m')
    expect(weeks[1]?.map((d) => d.value)).toEqual([1, 2, 0, 'f', 'f', 'f', 'f'])
  })
})

describe('squadHeatmap', () => {
  const none = new Set<string>()
  const squad = squadHeatmap(
    [
      { runs: [run('2026-12-07', 30), run('2026-12-08', 30)], planned: none },
      { runs: [run('2026-12-07', 30)], planned: new Set(['2026-12-01']) },
    ],
    today,
    2,
  )

  it('is darker the more of the squad ran, and missed when nobody did', () => {
    expect(squad[1]?.slice(0, 3).map((d) => d.value)).toEqual([4, 2, 0])
    expect(squad[0]?.[1]?.value).toBe('m')
  })
})
