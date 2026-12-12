import { describe, expect, it } from 'vitest'
import { usualDistances } from './history'

const today = '2026-12-10'
const run = (date: string, distanceKm: number) => ({ date, distanceKm })

describe('usualDistances', () => {
  it('offers a long one only once when it is usual too', () => {
    const runs = [run('2026-11-01', 20), run('2026-11-08', 20)]
    expect(usualDistances(runs, today).filter((k) => k === 20)).toHaveLength(1)
  })

  it('offers what you run most, short to long, rounded to half a km', () => {
    const runs = [
      run('2026-12-01', 7.9),
      run('2026-12-03', 8.1),
      run('2026-12-05', 12.2),
      run('2026-12-07', 16),
      run('2026-12-08', 8),
      run('2026-11-30', 12),
    ]
    expect(usualDistances(runs, today)).toEqual([5, 8, 12, 16, 20, 30, 40])
  })
  it('fills in common distances and skips old runs', () => {
    expect(usualDistances([run('2026-01-01', 30)], today)).toEqual([5, 8, 10, 15, 20, 30, 40])
  })
})
