import { describe, expect, it } from 'vitest'
import { EASY_EFFORT } from '../config/intensity'
import { sampleRun } from '../test/fixtures'
import { classifyImported } from './classify'

// Age 40: max heart rate 180. Below 108 is 1, from 108 2, from 126 3, from 144 4, from 162 5.
const one = (over: object, age: number | null = 40, known: ReturnType<typeof sampleRun>[] = []) => {
  const [run] = classifyImported([sampleRun({ distanceKm: 6, notes: 'Run', ...over })], age, known)
  return [run?.type, run?.effort]
}

describe('type and effort of imported runs', () => {
  it('hard beats make an unnamed run Fast', () => {
    expect(one({ avgHeartRate: 143 })).toEqual(['easy', 5])
    expect(one({ avgHeartRate: 144 })).toEqual(['fast', 7])
    expect(one({ avgHeartRate: 143, maxHeartRate: 172 })).toEqual(['fast', 7]) // peak lifts
  })
  it('effort of easy runs follows intensity', () => {
    expect(one({ avgHeartRate: 100 })).toEqual(['easy', 2])
    expect(one({ avgHeartRate: 110 })).toEqual(['easy', 4])
  })
  it('the title wins over beats, and distance wins over beats', () => {
    expect(one({ notes: 'City race', avgHeartRate: 100 })).toEqual(['race', 9])
    expect(one({ notes: 'Intervals', avgHeartRate: 100 })).toEqual(['fast', 7])
    const runs = [3, 3, 3, 20].map((distanceKm, i) =>
      sampleRun({ id: `r${i}`, distanceKm, notes: 'Run', avgHeartRate: 170 }),
    )
    expect(classifyImported(runs, 40).at(-1)?.type).toBe('long')
  })
  it('without beats or age nothing is guessed from beats', () => {
    expect(one({})).toEqual(['easy', 4])
    expect(one({ avgHeartRate: 175 }, null)).toEqual(['easy', 4])
  })
  it('runs already in the log raise your max', () => {
    const known = [sampleRun({ id: 'k', maxHeartRate: 200 })]
    expect(one({ avgHeartRate: 150 })).toEqual(['fast', 7])
    expect(one({ avgHeartRate: 150 }, 40, known)).toEqual(['easy', 5])
  })
  it('a guessed effort never reaches the rest-day warning', () => {
    for (const effort of Object.values(EASY_EFFORT)) expect(effort).toBeLessThan(7)
  })
})
