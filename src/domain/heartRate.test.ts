import { describe, expect, it } from 'vitest'
import { sampleRun } from '../test/fixtures'
import { heartRateLeftOut, withoutHeartRate } from './heartRate'

describe('withoutHeartRate', () => {
  it('removes beats, keeps everything else, and counts what it touched', () => {
    const runs = [
      sampleRun({ id: 'a', avgHeartRate: 150, maxHeartRate: 180, notes: 'hills' }),
      sampleRun({ id: 'b', maxHeartRate: 170 }),
      sampleRun({ id: 'c' }),
    ]
    const { runs: clean, stripped } = withoutHeartRate(runs)
    expect(stripped).toBe(2)
    expect(clean.map((r) => r.id)).toEqual(['a', 'b', 'c'])
    expect(clean.some((r) => 'avgHeartRate' in r || 'maxHeartRate' in r)).toBe(false)
    expect(clean[0]?.notes).toBe('hills')
    expect(clean[0]?.distanceKm).toBe(runs[0]?.distanceKm)
  })

  it('does not change the runs it was given', () => {
    const run = sampleRun({ avgHeartRate: 150 })
    withoutHeartRate([run])
    expect(run.avgHeartRate).toBe(150)
  })
})

describe('heartRateLeftOut', () => {
  it('says nothing when nothing was left out', () => expect(heartRateLeftOut(0)).toBeNull())
  it('says how many runs', () => {
    expect(heartRateLeftOut(1)).toMatch(/left out of 1 run\./)
    expect(heartRateLeftOut(3)).toMatch(/left out of 3 runs\./)
  })
})
