import { describe, expect, it } from 'vitest'
import { SAMPLE_PROFILE, sampleRun } from '../test/fixtures'
import {
  bucketPacePoints,
  sessionMix,
  gapByType,
  gapSummary,
  ghostGap,
  kmByPeriod,
  longestByPeriod,
  longestVsLimit,
  pacePoints,
  rangeChange,
  regressReasons,
  weeklyKm,
} from './dashboard'
import { addDays } from './dates'

const GOAL = 300 // 5:00 /km
/** 5 km run at the given pace (s/km). */
const at = (id: string, date: string, paceSec: number, over = {}) =>
  sampleRun({ id, date, distanceKm: 5, durationSec: 5 * paceSec, ...over })

describe('pace and gap to goal', () => {
  const runs = [at('b', '2026-11-03', 330), at('a', '2026-11-01', 320), at('c', '2026-11-05', 310)]

  it('lists runs oldest first with pace, gap and a rolling average', () => {
    expect(
      pacePoints(runs, GOAL).map((p) => [p.runId, p.paceSec, p.gapSec, p.rollingGapSec]),
    ).toEqual([
      ['a', 320, 20, 20],
      ['b', 330, 30, 25],
      ['c', 310, 10, 20],
    ])
  })

  it('keeps only the most recent runs', () => {
    expect(pacePoints(runs, GOAL, 2).map((p) => p.runId)).toEqual(['b', 'c'])
  })

  it('summarises the gap of the last 5 runs and the change vs the 5 before', () => {
    const ten = Array.from({ length: 10 }, (_, i) =>
      at(`r${i}`, addDays('2026-10-01', i), i < 5 ? 330 : 318),
    )
    expect(gapSummary(ten, GOAL)).toEqual({ currentSec: 18, changeSec: -12 }) // 12 s/km closer
    expect(gapSummary(runs, GOAL)).toEqual({ currentSec: 20, changeSec: null })
    expect(gapSummary([], GOAL)).toBeNull()
  })
})

describe('where you are missing', () => {
  it('averages the gap per run type, leaving out types you haven’t run', () => {
    const runs = [
      at('e1', '2026-11-01', 360, { type: 'easy' }),
      at('e2', '2026-11-02', 340, { type: 'easy' }),
      at('f1', '2026-11-03', 295, { type: 'fast' }),
    ]
    expect(gapByType(runs, GOAL)).toEqual([
      { type: 'zone2', label: 'Zone 2', runs: 2, avgGapSec: 50 },
      { type: 'intervals', label: 'Intervals', runs: 1, avgGapSec: -5 },
    ])
  })
})

describe('weekly km and longest run vs the spike limit', () => {
  const today = '2026-11-22' // Sunday; this week starts Mon 16 Nov
  const runs = [
    sampleRun({ id: 'a', date: '2026-11-03', distanceKm: 6 }),
    sampleRun({ id: 'b', date: '2026-11-05', distanceKm: 4.5 }),
    sampleRun({ id: 'c', date: '2026-11-18', distanceKm: 10 }), // big jump: 10 > 6 × 1.1
  ]

  it('adds up km per week, including empty weeks', () => {
    const weeks = weeklyKm(runs, today, 3)
    expect(weeks).toEqual([
      { weekStart: '2026-11-02', label: '2 Nov', km: 10.5 },
      { weekStart: '2026-11-09', label: '9 Nov', km: 0 },
      { weekStart: '2026-11-16', label: '16 Nov', km: 10 },
    ])
  })

  it('shows the longest run per week, the limit, and flags big jumps', () => {
    const weeks = longestVsLimit(null, runs, today, 3)
    expect(weeks[0]).toMatchObject({ longestKm: 6, limitKm: null, bigJump: false }) // fresh start
    expect(weeks[1]).toMatchObject({ longestKm: null, limitKm: 6.6 })
    expect(weeks[2]).toMatchObject({ longestKm: 10, limitKm: 6.6, bigJump: true })
  })
})

describe('Record Ghost gap', () => {
  it('shows where you’d be when the ghost finishes', () => {
    // Women's 10K record 31:05. A 5K in 25:00 → ~52:07 for 10K.
    const runs = [sampleRun({ date: '2026-11-20', distanceKm: 5, durationSec: 1500 })]
    const g = ghostGap(SAMPLE_PROFILE, runs, '2026-11-21')
    expect(g).toMatchObject({
      distanceLabel: '10K',
      ghostSec: 1865,
      yourKmAtGhostFinish: 6,
      behindKm: 4,
    })
  })

  it('falls back to the onboarding baseline, and has nothing without one', () => {
    expect(ghostGap(SAMPLE_PROFILE, [], '2026-11-21')).not.toBeNull()
    expect(
      ghostGap({ ...SAMPLE_PROFILE, baseline: { kind: 'unknown' } }, [], '2026-11-21'),
    ).toBeNull()
  })
})

describe('honest regress reasons', () => {
  const today = '2026-11-28'
  const easy = (id: string, date: string, effort: number, km = 5) =>
    sampleRun({ id, date, type: 'easy', effort, distanceKm: km })

  it('says "tired, not slower" when easy runs felt hard lately', () => {
    const runs = [
      ...[40, 37, 34, 31].map((d, i) => easy(`b${i}`, addDays(today, -d), 4)),
      ...[10, 7, 4, 1].map((d, i) => easy(`r${i}`, addDays(today, -d), 7)),
    ]
    expect(regressReasons(runs, today)).toContain('high-effort')
  })

  it('notices fewer runs', () => {
    const runs = [
      ...[50, 46, 42, 38, 34, 30].map((d, i) => easy(`b${i}`, addDays(today, -d), 4)),
      easy('r0', addDays(today, -5), 4),
    ]
    expect(regressReasons(runs, today)).toContain('fewer-runs')
  })

  it('admits when there is no clear pattern', () => {
    const runs = [40, 33, 26, 19, 12, 5].map((d, i) => easy(`r${i}`, addDays(today, -d), 4))
    expect(regressReasons(runs, today)).toEqual(['unclear'])
  })

  it('notices a jump in weekly km', () => {
    const runs = [
      ...[50, 43, 36, 29].map((d, i) => easy(`b${i}`, addDays(today, -d), 4, 5)),
      ...[12, 10, 8, 5, 3, 1].map((d, i) => easy(`r${i}`, addDays(today, -d), 4, 8)),
    ]
    expect(regressReasons(runs, today)).toContain('more-km')
  })
})

describe('time ranges on the dashboard', () => {
  it('groups long ranges into one point per week, the average of its runs', () => {
    const runs = [
      at('a', '2026-11-02', 320), // Mon
      at('b', '2026-11-04', 340, { type: 'long' }),
      at('c', '2026-11-06', 330), // same week
      at('d', '2026-11-10', 300), // next week
    ]
    const weeks = bucketPacePoints(pacePoints(runs, GOAL, Infinity), 'week')
    expect(weeks.map((w) => [w.date, w.label, w.paceSec, w.gapSec, w.runs, w.type])).toEqual([
      ['2026-11-02', '2 Nov', 330, 30, 3, 'easy'],
      ['2026-11-09', '9 Nov', 300, 0, 1, 'easy'],
    ])
    const months = bucketPacePoints(pacePoints(runs, GOAL, Infinity), 'month')
    expect(months.map((m) => [m.label, m.runs])).toEqual([['Nov 2026', 4]])
    expect(bucketPacePoints(pacePoints(runs, GOAL, Infinity), 'run')).toHaveLength(4)
  })

  it('compares the first and last 5 runs of the range, or halves with fewer than 10', () => {
    const ten = Array.from({ length: 10 }, (_, i) =>
      at(`r${i}`, addDays('2026-10-01', i), i < 5 ? 340 : 320),
    )
    expect(rangeChange(ten, GOAL)).toEqual({
      startSec: 40,
      endSec: 20,
      changeSec: -20,
      runsEach: 5,
    })
    expect(rangeChange(ten.slice(0, 7), GOAL)).toMatchObject({ runsEach: 3, changeSec: -13 })
    expect(rangeChange([at('x', '2026-10-01', 320), at('y', '2026-10-02', 330)], GOAL)).toEqual({
      startSec: 20,
      endSec: 30,
      changeSec: 10,
      runsEach: 1,
    })
    expect(rangeChange([at('x', '2026-10-01', 320)], GOAL)).toBeNull()
  })

  it('adds up km per calendar month, empty months included', () => {
    const runs = [
      at('a', '2026-09-30', 300),
      at('b', '2026-11-01', 300),
      at('c', '2026-11-30', 300),
    ]
    expect(kmByPeriod(runs, '2026-09-15', '2026-11-30', 'month')).toEqual([
      { weekStart: '2026-09-01', label: 'Sep 2026', km: 5, month: true },
      { weekStart: '2026-10-01', label: 'Oct 2026', km: 0, month: true },
      { weekStart: '2026-11-01', label: 'Nov 2026', km: 10, month: true },
    ])
  })

  it('finds the longest run per month', () => {
    const runs = [
      at('a', '2026-10-03', 300),
      sampleRun({ id: 'b', date: '2026-10-20', distanceKm: 9 }),
    ]
    const [oct] = longestByPeriod(null, runs, '2026-10-01', '2026-10-31', 'month')
    expect(oct).toMatchObject({ label: 'Oct 2026', longestKm: 9 })
  })

  it('estimates the Record Ghost from the range when given one', () => {
    const old = sampleRun({ id: 'old', date: '2026-01-10', distanceKm: 10, durationSec: 2400 })
    const recent = sampleRun({ id: 'new', date: '2026-11-20', distanceKm: 10, durationSec: 3300 })
    const last90 = ghostGap(SAMPLE_PROFILE, [old, recent], '2026-11-21')
    const year = ghostGap(SAMPLE_PROFILE, [old, recent], '2026-11-21', '2025-11-22')
    expect(year?.yourSec).toBeLessThan(last90?.yourSec ?? 0)
  })
})

describe('sessionMix', () => {
  it('counts runs and km per session in the usual order, leaving out what was never run', () => {
    const runs = [
      sampleRun({ id: 'a', type: 'long', distanceKm: 15 }),
      sampleRun({ id: 'b', type: 'easy', distanceKm: 6 }),
      sampleRun({ id: 'c', type: 'easy', distanceKm: 6.5 }),
      sampleRun({ id: 'd', type: 'fast', focus: 'hills', distanceKm: 8 }),
    ]
    expect(sessionMix(runs)).toEqual([
      { id: 'zone2', name: 'Zone 2', runs: 2, km: 12.5 },
      { id: 'long', name: 'Long', runs: 1, km: 15 },
      { id: 'hills', name: 'Hills', runs: 1, km: 8 },
    ])
  })
})
