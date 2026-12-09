import { describe, expect, it } from 'vitest'
import { SAMPLE_PROFILE, sampleRun } from '../test/fixtures'
import { addDays } from './dates'
import { goalProgress } from './goalProgress'
import type { Run } from './types'

// Goal pace is 315 s/km; the plan started 2026-11-21.
const goal = SAMPLE_PROFILE.goalPaceSecPerKm
const plain = (r: Run) => r.durationSec / r.distanceKm
const runs = (paces: number[], start = SAMPLE_PROFILE.classChosenOn) =>
  paces.map((p, i) =>
    sampleRun({ id: `r${i}`, date: addDays(start, i), distanceKm: 10, durationSec: p * 10 }),
  )
const today = '2027-06-01'
const progress = (paces: number[], start?: string) =>
  goalProgress(SAMPLE_PROFILE, runs(paces, start), today, plain)

describe('progress toward goal pace', () => {
  it('needs 3 runs', () => {
    expect(progress([360, 350])).toBeNull()
    expect(progress([360, 350, 340])).toMatchObject({ paceSec: 350, gapSec: 35, runsUsed: 3 })
  })

  it('averages the last 5 runs only', () => {
    const p = progress([400, 400, 330, 330, 330, 330, 330])
    expect(p).toMatchObject({ paceSec: 330, gapSec: 15, runsUsed: 5, changeSec: null })
  })

  it('has no start, and no share closed, until 10 runs since the plan began', () => {
    const p = progress([360, 360, 360, 360, 360, 340, 340, 340, 340])
    expect(p?.startGapSec).toBeNull()
    expect(p?.closedPct).toBeNull()
  })

  it('shows the share of the starting gap closed, and the change against the 5 before', () => {
    // Start gap 45, now 15: 30 of 45 closed = 67%. 5 s/km faster than the 5 before.
    const p = progress([360, 360, 360, 360, 360, 335, 335, 335, 335, 335, 330, 330, 330, 330, 330])
    expect(p).toMatchObject({ gapSec: 15, startGapSec: 45, closedPct: 67, changeSec: -5 })
  })

  it('slower than before is a positive change', () => {
    const p = progress([330, 330, 330, 330, 330, 340, 340, 340, 340, 340])
    expect(p?.changeSec).toBe(10)
  })

  it('keeps the share between 0 and 100', () => {
    const past = progress([360, 360, 360, 360, 360, 300, 300, 300, 300, 300])
    expect(past).toMatchObject({ gapSec: -15, closedPct: 100 })
    const worse = progress([330, 330, 330, 330, 330, 400, 400, 400, 400, 400])
    expect(worse?.closedPct).toBe(0)
  })

  it('no share when you started on goal pace or faster', () => {
    const p = progress([goal, goal, goal, goal, goal, 320, 320, 320, 320, 320])
    expect(p?.startGapSec).toBe(0)
    expect(p?.closedPct).toBeNull()
  })

  it('runs before the plan began count for "now" but not for the start', () => {
    const before = runs([500, 500, 500], '2026-10-01')
    const after = runs([360, 360, 360, 360, 360, 330, 330, 330, 330, 330])
    const p = goalProgress(SAMPLE_PROFILE, [...before, ...after], today, plain)
    expect(p?.startGapSec).toBe(45)
  })

  it('ignores runs dated after today', () => {
    const p = goalProgress(
      SAMPLE_PROFILE,
      runs([360, 360, 360, 300]),
      addDays(SAMPLE_PROFILE.classChosenOn, 2),
      plain,
    )
    expect(p).toMatchObject({ paceSec: 360, runsUsed: 3 })
  })

  it('uses the climbing-adjusted pace by default', () => {
    const hilly = runs([360, 360, 360]).map((r) => ({ ...r, elevationGainM: 100 }))
    const p = goalProgress(SAMPLE_PROFILE, hilly, today)
    expect(p?.paceSec).toBeLessThan(360)
  })
})
