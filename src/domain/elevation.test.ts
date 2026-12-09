import { describe, expect, it } from 'vitest'
import { SAMPLE_PROFILE, sampleRun } from '../test/fixtures'
import { comparablePace, gapByType, gapSummary, ghostGap, pacePoints } from './dashboard'
import { addDays } from './dates'
import { earningEvents } from './economy'
import { effortKm, realKm } from './elevation'
import { baselineEstimate, bestEstimate, progression, regressAt, speedBarSec } from './levels'
import type { Profile, Run } from './types'

const TODAY = '2026-11-28'
/** 10 km, `pace` s/km, `climb` m up, `ago` days before today. */
const run = (ago: number, pace: number, climb?: number, over: Partial<Run> = {}): Run => {
  const r = sampleRun({
    id: `${ago}-${pace}`,
    date: addDays(TODAY, -ago),
    distanceKm: 10,
    durationSec: 10 * pace,
    ...over,
  })
  return climb === undefined ? r : { ...r, elevationGainM: climb }
}
const kms = (runs: Run[]) => runs.map(effortKm(runs))

describe('effort km', () => {
  it('100 m up counts as one more km; unknown climbing as none', () => {
    expect(kms([run(1, 360, 500), run(2, 360, 0), run(3, 360)])).toEqual([15, 10, 10])
  })
  it('a run it was never told about keeps its real distance', () => {
    expect(effortKm([])(run(1, 360, 500))).toBe(10)
  })
  it('ignores climbing that makes the run impossibly fast', () => {
    expect(kms([run(1, 360, 2000)])).toEqual([30]) // exactly 2:00/km
    expect(kms([run(1, 359, 2000)])).toEqual([10])
  })
  it('ignores climbing far from your own level, once there are 5 runs to tell', () => {
    const normal = [2, 4, 6, 8].map((d) => run(d, 400, 0))
    const ok = run(1, 450, 500) // 5:00 flat, exactly 75% of 6:40
    const broken = run(1, 450, 501)
    expect(kms([ok, ...normal])[0]).toBe(15)
    expect(kms([broken, ...normal])[0]).toBe(10)
    expect(kms([broken, ...normal.slice(1)])[0]).toBeCloseTo(15.01)
  })
  it('does not depend on the order of the list', () => {
    const list = [run(1, 450, 900), ...[2, 4, 6, 8].map((d) => run(d, 400, 0))]
    const km = (runs: Run[]) => runs.map(effortKm(runs))
    expect(km([...list].reverse()).reverse()).toEqual(km(list))
    expect(km(list)[0]).toBe(10)
    const later = [run(1, 400, 0), run(2, 400, 0), run(3, 400, 0), run(4, 400, 0)]
    expect(km([...later, run(9, 450, 900)])[4]).toBe(19)
  })
  it('compares with the 90 days before the run only: later runs never change it', () => {
    const r = run(100, 450, 900) // 3:57 flat
    const later = [10, 11, 12, 13, 14].map((d) => run(d, 400, 0))
    const longBefore = [191, 192, 193, 194].map((d) => run(d, 400, 0))
    expect(kms([r, ...later, ...longBefore])[0]).toBe(19)
    const before = [190, 189, 188, 187].map((d) => run(d, 400, 0))
    expect(kms([r, ...before])[0]).toBe(10)
  })
})

describe('levels count climbing', () => {
  const profile: Profile = {
    ...SAMPLE_PROFILE,
    classChosenOn: '2026-09-07',
    baseline: { kind: 'race', distance: '10k', timeSec: 3600 },
  }
  it('a hilly run is better evidence than the watch says', () => {
    const runs = [run(1, 420, 500)] // 70 min, 15 flat km
    expect(bestEstimate(runs, 10)).toBe(4200)
    expect(bestEstimate(runs, 10, effortKm(runs))).toBeLessThan(2800)
  })
  it('hills do not make a short run long enough, nor a half marathon a marathon', () => {
    const short = [run(1, 360, 100, { distanceKm: 1.9, durationSec: 700 })]
    expect(bestEstimate(short, 10, effortKm(short))).toBeNull()
    const half = [run(1, 360, 1000, { distanceKm: 21, durationSec: 9000 })]
    expect(bestEstimate(half, 10, effortKm(half))).toBeCloseTo(9000 * (10 / 31) ** 1.06, 5)
  })
  it('moving to the mountains is not "slower"; being slower on the same hills is', () => {
    const before = [34, 37, 40].map((d) => run(d, 360, 0))
    const month = (pace: number, climb: number) => [2, 5, 8].map((d) => run(d, pace, climb))
    expect(regressAt([...before, ...month(440, 0)], TODAY)?.slowerSecPerKm).toBe(80)
    expect(regressAt([...before, ...month(440, 300)], TODAY)).toBeNull()
    expect(regressAt([...before, ...month(600, 100)], TODAY)?.slowerSecPerKm).toBe(240)
  })
  it('moving down to the flat is not "slower" either', () => {
    const hilly = [34, 37, 40].map((d) => run(d, 400, 500))
    expect(regressAt([...hilly, ...[2, 5, 8].map((d) => run(d, 380, 0))], TODAY)).toBeNull()
  })
  it('shows what the hills are worth in the next level', () => {
    const p = progression(profile, [run(1, 400, 300), run(3, 400, 300)], TODAY)
    const faster = p.next?.requirements.find((r) => r.label === 'Faster than when you started')
    expect(faster).toMatchObject({ met: true })
    expect(parseFloat(faster?.have ?? '')).toBeGreaterThan(10)
  })
  it('never takes a level away: whatever plain pace reached is still reached', () => {
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    let higher = 0
    for (let n = 0; n < 150; n++) {
      const p: Profile = {
        ...profile,
        sex: 'men',
        baseline: rnd() < 0.7 ? { kind: 'unknown' } : profile.baseline,
      }
      const runs = Array.from({ length: 10 + Math.floor(rnd() * 30) }, (_, i) =>
        run(i * 2, 250 + rnd() * 200, rnd() < 0.8 ? Math.round(rnd() * 800) : undefined, {
          distanceKm: 8,
          durationSec: Math.round(8 * (200 + rnd() * 220)),
        }),
      )
      const flat = runs.map(({ elevationGainM, ...r }): Run => (void elevationGainM, r))
      const events = earningEvents(p, runs, TODAY).map((e) => ({ ...e, xp: e.xp * 3 }))
      const now = progression(p, runs, TODAY, events)
      const was = progression(p, flat, TODAY, events)
      expect(now.earnedLevel).toBeGreaterThanOrEqual(was.earnedLevel)
      if (was.regress === null) expect(now.regress).toBeNull()
      if (now.earnedLevel > was.earnedLevel) higher++
    }
    expect(higher).toBeGreaterThan(10) // or this proves nothing
  })
  it('a hilly first month as the starting point costs no level on later flat runs', () => {
    const p: Profile = { ...profile, baseline: { kind: 'unknown' } }
    const hilly = [80, 78, 76, 74].map((d) => run(d, 420, 600))
    const flat = Array.from({ length: 14 }, (_, i) => run(i * 2, 380, 0))
    const runs = [...hilly, ...flat]
    expect(baselineEstimate(p, runs, effortKm(runs))).toBeLessThan(380 * 10)
    expect(progression(p, runs, TODAY).earnedLevel).toBeGreaterThanOrEqual(4)
  })
  it('speed levels accept climbing too', () => {
    const bar = speedBarSec(7, profile)
    const r = run(1, 400, 300)
    expect(bestEstimate([r], 10, realKm)).toBeGreaterThan(bar)
    expect(bestEstimate([r], 10, effortKm([r]))).toBeLessThan(bar)
  })
})

describe('pace against the goal', () => {
  const goal = 300
  const runs = [run(1, 360, 200), run(2, 360)]
  const of = (over: Partial<Profile>, list = runs) =>
    list.map(comparablePace({ ...SAMPLE_PROFILE, ...over }, list, TODAY))
  it('climbing is taken off, unknown climbing is left alone', () => {
    expect(of({})).toEqual([300, 360])
  })
  it('asphalt runs with climbing count too', () => {
    expect(of({ category: 'asphalt', baseline: { kind: 'unknown' } })).toEqual([300, 360])
  })
  it('a race judged as hilly as your runs: the pace is put back on those hills', () => {
    const list = [run(1, 360, 200), run(2, 360, 200), run(3, 300, 0), run(4, 420, 400)]
    // 20 m per km on average: a goal race counts as 12 km
    expect(of({ baseline: { kind: 'unknown' }, category: 'trail' }, list)).toEqual([
      360, 360, 360, 360,
    ])
  })
  it('unknown climbing stays plain even when the race is hilly', () => {
    const list = [run(1, 360, 200), run(2, 400)]
    const [known, unknown] = of({ baseline: { kind: 'unknown' }, category: 'trail' }, list)
    expect([known, unknown]).toEqual([330, 400])
  })
  it('a broken barometer leaves the pace alone', () => {
    const list = [run(1, 360, 9000), run(2, 360, 200), run(3, 360, 200)]
    expect(of({ baseline: { kind: 'unknown' }, category: 'trail' }, list)[0]).toBe(360)
  })
  it('feeds the trend, the summary and the types, and keeps the real pace beside it', () => {
    const paceOf = comparablePace(SAMPLE_PROFILE, runs, TODAY)
    expect(pacePoints(runs, goal, 30, paceOf)).toMatchObject([
      { paceSec: 360, effortPaceSec: 360, gapSec: 60 },
      { paceSec: 360, effortPaceSec: 300, gapSec: 0, rollingGapSec: 30 },
    ])
    expect(gapSummary(runs, goal, paceOf)?.currentSec).toBe(30)
    expect(gapByType(runs, goal, paceOf)).toMatchObject([{ avgGapSec: 30 }])
  })
  it('the Record Ghost sees the climbing', () => {
    const behind = (r: Run) => ghostGap(SAMPLE_PROFILE, [r], TODAY)?.behindKm ?? 0
    expect(behind(run(1, 360, 300))).toBeLessThan(behind(run(1, 360, 0)))
    const old = { ...SAMPLE_PROFILE, baseline: { kind: 'unknown' as const } }
    const sec = (c: number) => ghostGap(old, [run(200, 360, c)], TODAY)?.yourSec ?? 0
    expect(sec(300)).toBeLessThan(sec(0))
  })
})
