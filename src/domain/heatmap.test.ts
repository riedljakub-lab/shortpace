import { describe, expect, it } from 'vitest'
import { heatmapWeeks } from './heatmap'

const run = (date: string, min: number, type: 'easy' | 'long' = 'easy') => ({
  date,
  durationSec: min * 60,
  type,
})

describe('heatmapWeeks', () => {
  // A Wednesday.
  const today = '2026-12-09'
  const weeks = heatmapWeeks(
    [
      run('2026-12-07', 20),
      run('2026-12-08', 20),
      run('2026-12-08', 20),
      run('2026-12-09', 70),
      run('2026-11-30', 25, 'long'),
    ],
    today,
    2,
  )

  it('runs Monday to Sunday and ends with this week', () => {
    expect(weeks).toHaveLength(2)
    expect(weeks[0]?.[0]?.date).toBe('2026-11-30')
    expect(weeks[1]?.[6]?.date).toBe('2026-12-13')
  })

  it('grades a day by its minutes, adding runs up; a long run is the darkest', () => {
    expect(weeks[1]?.slice(0, 4).map((d) => d.level)).toEqual([1, 2, 3, 0])
    expect(weeks[0]?.[0]?.level).toBe(4)
    expect(weeks[1]?.map((d) => d.future)).toEqual([false, false, false, true, true, true, true])
  })
})
