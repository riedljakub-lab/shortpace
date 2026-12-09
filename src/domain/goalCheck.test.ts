import { describe, expect, it } from 'vitest'
import { sampleRun } from '../test/fixtures'
import { flatKm } from './elevation'
import { goalCheck, needsTerrain, suggestedPace, type GoalCheckInput } from './goalCheck'
import { predictTime } from './riegel'
import { realityCheck } from './realityCheck'

const today = '2026-11-30'
const run = (over = {}) =>
  sampleRun({ date: '2026-11-20', distanceKm: 10, durationSec: 3600, ...over })
const check = (over: Partial<GoalCheckInput>) =>
  goalCheck({
    category: 'trail',
    distanceClass: '10k',
    goalPaceSecPerKm: 360,
    runs: [run({ elevationGainM: 0 })],
    terrain: null,
    today,
    ...over,
  })
const predicted = (c: ReturnType<typeof goalCheck>) =>
  c.check.status === 'no-baseline' ? null : Math.round(c.check.predicted.timeSec)

describe('climbing', () => {
  it('100 m up counts like 1 flat km', () => {
    expect(flatKm(10, 300)).toBe(13)
  })

  it('on asphalt, climbing in a run makes the flat prediction faster', () => {
    const flat = check({ category: 'asphalt' })
    const hilly = check({ category: 'asphalt', runs: [run({ elevationGainM: 300 })] })
    expect(predicted(flat)).toBe(3600)
    expect(predicted(hilly)).toBe(Math.round(predictTime(3600, 13, 10, 1.06)))
    expect(hilly.goalClimbM).toBe(0)
  })

  it('off asphalt, the race is as hilly as the runs', () => {
    const c = check({ runs: [run({ elevationGainM: 300 })], distanceClass: 'half' })
    expect(c.goalClimbM).toBe(633) // 30 m per km over 21.1 km
    const same = check({ runs: [run({ elevationGainM: 300 })] })
    expect(same.goalClimbM).toBe(300)
    expect(predicted(same)).toBe(3600) // same distance, same hills: same time
  })

  it('hills do not turn a half marathon into marathon maths', () => {
    const c = check({ runs: [run({ elevationGainM: 300 })], distanceClass: 'half' })
    expect(predicted(c)).toBe(Math.round(predictTime(3600, 13, 21.0975 + 6.33, 1.06)))
  })
})

describe('unknown climbing', () => {
  const unknown = run()
  it('asphalt counts it as flat and never asks', () => {
    expect(needsTerrain('asphalt', [unknown], today)).toBe(false)
    const c = check({ category: 'asphalt', runs: [unknown], terrain: 'mountain' })
    expect(c.evidence).toMatchObject({ climbM: 0, climbIsGuess: true, flatKm: 10 })
  })
  it('the other three ask', () => {
    for (const category of ['trail', 'ultra-trail', 'universal'] as const) {
      expect(needsTerrain(category, [unknown], today)).toBe(true)
      expect(needsTerrain(category, [run({ elevationGainM: 0 })], today)).toBe(false) // flat is known
    }
  })
  it('does not ask because of runs the check ignores', () => {
    expect(needsTerrain('trail', [run({ date: '2026-01-01' })], today)).toBe(false)
  })
  it('a run known to be flat stays flat, whatever the answer', () => {
    expect(check({ terrain: 'mountain' }).evidence).toMatchObject({
      climbM: 0,
      climbIsGuess: false,
    })
  })
  it('the answer fills only the gaps', () => {
    const c = check({ runs: [unknown], terrain: 'hilly' })
    expect(c.evidence).toMatchObject({ climbM: 250, climbIsGuess: true, flatKm: 12.5 })
    const known = check({ runs: [run({ elevationGainM: 40 })], terrain: 'mountain' })
    expect(known.evidence).toMatchObject({ climbM: 40, climbIsGuess: false })
  })
})

describe('which run counts', () => {
  it('uses the best recent run, not old, future or tiny ones', () => {
    const c = check({
      runs: [
        run({ id: 'ok', elevationGainM: 0 }),
        run({ id: 'old', elevationGainM: 0, date: '2026-08-01', durationSec: 2000 }),
        run({ id: 'future', elevationGainM: 0, date: '2026-12-02', durationSec: 2000 }),
        run({ id: 'tiny', elevationGainM: 0, distanceKm: 0.5, durationSec: 80 }),
        run({ id: 'slow', elevationGainM: 0, durationSec: 4000 }),
      ],
    })
    expect(c.evidence?.run.id).toBe('ok')
  })
  it('ignores a run with impossible climbing, for the prediction and for the race', () => {
    const broken = run({ id: 'broken', elevationGainM: 5000 })
    const c = check({ runs: [run({ id: 'ok', elevationGainM: 0 }), broken] })
    expect(c.evidence?.run.id).toBe('ok')
    expect(c.goalClimbM).toBe(0)
  })
  it('ignores a run far off your others, but never a normal good day', () => {
    const usual = [1, 2, 3, 4].map((n) => run({ id: `u${n}`, elevationGainM: 0 }))
    const best = (last: object) =>
      check({ runs: [...usual, run({ id: 'x', ...last })] }).evidence?.run.id
    expect(best({ elevationGainM: 1200 })).not.toBe('x') // 2:44 flat against a usual 6:00
    expect(best({ elevationGainM: 0, durationSec: 3000 })).toBe('x') // 5:00: a good race
  })
  it('says nothing without a usable run', () => {
    expect(check({ runs: [] }).check.status).toBe('no-baseline')
  })
})

describe('suggested goal', () => {
  const at = (goalPaceSecPerKm: number, durationSec = 3612) =>
    check({ goalPaceSecPerKm, runs: [run({ elevationGainM: 0, durationSec })] }).check
  it('rounds up to 5 seconds and is then within reach', () => {
    expect(suggestedPace(at(300))).toBe(365) // 361.2 → 365
    expect(at(365).status).toBe('within-reach')
    expect(suggestedPace(at(300, 3600))).toBe(360)
  })
  it('suggests nothing when the goal is fine or unknown, or the pace is off the scale', () => {
    expect(suggestedPace(at(400))).toBeNull()
    expect(suggestedPace(check({ runs: [] }).check)).toBeNull()
    expect(suggestedPace(at(300, 9600))).toBeNull()
  })
  it('works for the answers too', () => {
    const c = realityCheck({
      baseline: { kind: 'race', distance: '5k', timeSec: 1500 },
      distanceClass: '10k',
      goalPaceSecPerKm: 240,
    })
    expect(suggestedPace(c)).toBe(315)
  })
})
