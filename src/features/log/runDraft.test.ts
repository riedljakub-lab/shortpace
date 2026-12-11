import { describe, expect, it } from 'vitest'
import {
  draftToRun,
  emptyRunDraft,
  liveIntensity,
  livePace,
  parseSplits,
  prefilledRunDraft,
  validateRunDraft,
  type RunDraft,
} from './runDraft'

const TODAY = '2026-11-21'
const GOOD: RunDraft = {
  ...emptyRunDraft(TODAY),
  date: '2026-11-20',
  distanceKm: '8,5',
  duration: '47:00',
  type: 'long',
  effort: '3',
}

describe('validateRunDraft', () => {
  it('accepts a minimal valid run', () => {
    expect(validateRunDraft(GOOD, TODAY)).toEqual({})
  })

  it('asks for distance, time and effort on an empty form', () => {
    const errors = validateRunDraft(emptyRunDraft(TODAY), TODAY)
    expect(Object.keys(errors).sort()).toEqual(['distanceKm', 'duration', 'effort'])
  })

  it('refuses future dates', () => {
    expect(validateRunDraft({ ...GOOD, date: '2026-11-22' }, TODAY).date).toMatch(/future/)
    expect(validateRunDraft({ ...GOOD, date: TODAY }, TODAY).date).toBeUndefined()
  })

  it('catches impossible paces as typos', () => {
    // 10 km in 10 minutes = 1:00/km
    expect(
      validateRunDraft({ ...GOOD, distanceKm: '10', duration: '10:00' }, TODAY).duration,
    ).toMatch(/1:00 \/km, faster than any world record/)
    // 1 km in 45 minutes = 45:00/km
    expect(
      validateRunDraft({ ...GOOD, distanceKm: '1', duration: '45:00' }, TODAY).duration,
    ).toMatch(/slower than walking/)
  })

  it('checks optional heart rate, notes and splits only when filled in', () => {
    expect(validateRunDraft({ ...GOOD, avgHeartRate: '150' }, TODAY)).toEqual({})
    expect(validateRunDraft({ ...GOOD, avgHeartRate: '15' }, TODAY).avgHeartRate).toBeDefined()
    expect(validateRunDraft({ ...GOOD, avgHeartRate: '150.5' }, TODAY).avgHeartRate).toBeDefined()
    expect(validateRunDraft({ ...GOOD, notes: 'x'.repeat(501) }, TODAY).notes).toBeDefined()
    expect(validateRunDraft({ ...GOOD, splits: '5:31, 5:28' }, TODAY)).toEqual({})
    expect(validateRunDraft({ ...GOOD, splits: '5:31, fast' }, TODAY).splits).toBeDefined()
  })

  it('allows a partial last km, but not more splits than km', () => {
    const nine = Array(9).fill('5:30').join(', ')
    const ten = Array(10).fill('5:30').join(', ')
    expect(validateRunDraft({ ...GOOD, splits: nine }, TODAY).splits).toBeUndefined() // 8.5 km → 9 ok
    expect(validateRunDraft({ ...GOOD, splits: ten }, TODAY).splits).toMatch(
      /10 splits for a 8.5 km/,
    )
  })
})

describe('parseSplits', () => {
  it('accepts commas, semicolons and spaces', () => {
    expect(parseSplits('5:31, 5:28;5:40 5:02')).toEqual([331, 328, 340, 302])
    expect(parseSplits('5:31, oops')).toBeNull()
  })
})

describe('livePace', () => {
  it('shows pace once distance and time make sense', () => {
    expect(livePace(GOOD)).toBeCloseTo(331.76, 1)
    expect(livePace({ ...GOOD, duration: '' })).toBeNull()
  })
})

describe('draftToRun', () => {
  const opts = { id: 'abc', now: new Date('2026-11-21T08:00:00Z'), today: TODAY }

  it('builds a clean run and leaves empty optional fields out', () => {
    expect(draftToRun(GOOD, opts)).toEqual({
      id: 'abc',
      date: '2026-11-20',
      distanceKm: 8.5,
      durationSec: 2820,
      type: 'long',
      effort: 6,
      source: 'manual',
      createdAt: '2026-11-21T08:00:00.000Z',
    })
  })

  it('keeps optional fields when filled in', () => {
    const run = draftToRun(
      { ...GOOD, avgHeartRate: ' 148 ', notes: ' Hilly ', splits: '5:31, 5:28' },
      opts,
    )
    expect(run).toMatchObject({ avgHeartRate: 148, notes: 'Hilly', splitsSecPerKm: [331, 328] })
  })

  it('refuses an invalid draft', () => {
    expect(() => draftToRun(emptyRunDraft(TODAY), opts)).toThrow()
  })
})

describe('climbing', () => {
  const draft = { ...emptyRunDraft('2026-11-20'), distanceKm: '8', duration: '47:00', effort: '4' }
  const run = (climbM: string) =>
    draftToRun({ ...draft, climbM }, { id: 'x', now: new Date(), today: '2026-11-20' })
  it('empty is unknown, 0 is flat', () => {
    expect(run('')).not.toHaveProperty('elevationGainM')
    expect(run('0').elevationGainM).toBe(0)
    expect(run(' 120 ').elevationGainM).toBe(120)
  })
  it('refuses anything but whole metres', () => {
    for (const climbM of ['-5', '1.5', 'abc', '15001']) {
      expect(validateRunDraft({ ...draft, climbM }, '2026-11-20').climbM, climbM).toBeDefined()
    }
  })
})

describe('beats', () => {
  const draft = { ...emptyRunDraft(TODAY), distanceKm: '8', duration: '47:00', effort: '4' }
  const error = (avgHeartRate: string, maxHeartRate: string) =>
    validateRunDraft({ ...draft, avgHeartRate, maxHeartRate }, TODAY).maxHeartRate
  const live = (avgHeartRate: string, maxHeartRate = '') =>
    liveIntensity({ ...draft, avgHeartRate, maxHeartRate }, 40, [], TODAY)
  it('refuses a highest below the average, and nonsense', () => {
    expect(error('150', '149')).toContain('below the average')
    expect(error('150', '150')).toBeUndefined()
    expect(error('', '170')).toBeUndefined()
    for (const bad of ['29', '251', '1.5', 'abc']) expect(error('', bad), bad).toBeDefined()
  })
  it('saves the highest', () => {
    const run = (maxHeartRate: string) =>
      draftToRun({ ...draft, maxHeartRate }, { id: 'x', now: new Date(), today: TODAY })
    expect(run('171').maxHeartRate).toBe(171)
    expect(run('')).not.toHaveProperty('maxHeartRate')
  })
  it('shows intensity while typing, once the beats make sense', () => {
    expect(live('143')).toBe(3)
    expect(live('143', '172')).toBe(4)
    expect(live('')).toBeNull()
    expect(live('143', '100')).toBeNull()
    expect(live('999')).toBeNull()
  })
})

describe('prefilled from the plan ("Did it")', () => {
  const today = '2026-12-03'
  const from = (query: string) => prefilledRunDraft(new URLSearchParams(query), today)

  it('takes date, distance and type, never the time', () => {
    expect(from('date=2026-12-01&km=8.5&type=long')).toMatchObject({
      date: '2026-12-01',
      distanceKm: '8.5',
      type: 'long',
      duration: '',
    })
  })
  it('a future, impossible or missing date becomes today', () => {
    expect(from('date=2026-12-04').date).toBe(today)
    expect(from('date=2026-02-30').date).toBe(today)
    expect(from('date=yesterday').date).toBe(today)
    expect(from('').date).toBe(today)
  })
  it('an impossible distance stays empty, an unknown type stays Easy', () => {
    expect(from('km=0').distanceKm).toBe('')
    expect(from('km=-5').distanceKm).toBe('')
    expect(from('km=301').distanceKm).toBe('')
    expect(from('km=300').distanceKm).toBe('300')
    expect(from('km=lots').distanceKm).toBe('')
    expect(from('type=sprint').type).toBe('easy')
    expect(from('').type).toBe('easy')
  })
})

describe('the plan fills the form', () => {
  const at = (q: string) => prefilledRunDraft(new URLSearchParams(q), TODAY)
  it('fills time from minutes, focus for fast runs, and an effort, so Done is one tap', () => {
    const d = at('date=2026-11-20&km=6.5&min=45&type=fast&focus=hills')
    expect(d).toMatchObject({ distanceKm: '6.5', duration: '45:00', type: 'fast', focus: 'hills' })
    expect(d.effort).toBe('3') // hills
    expect(at('min=90&type=long&km=16').duration).toBe('1:30:00')
  })
  it('ignores a focus that is unknown or not on a fast run, and odd minutes', () => {
    expect(at('type=fast&focus=swim').focus).toBe('')
    expect(at('type=easy&focus=hills').focus).toBe('')
    expect(at('min=-5&km=8').duration).toBe('')
    expect(at('km=8').effort).toBe('') // no time yet: you still rate it
  })
})

describe('effort 1–5', () => {
  const opts = { id: 'abc', now: new Date('2026-11-21T08:00:00Z'), today: TODAY }
  it('saves 1–5 as 2–10 and refuses anything else', () => {
    expect(draftToRun({ ...GOOD, effort: '5' }, opts).effort).toBe(10)
    expect(validateRunDraft({ ...GOOD, effort: '6' }, TODAY).effort).toBeDefined()
  })
  it('keeps focus only on fast runs', () => {
    expect(draftToRun({ ...GOOD, type: 'fast', focus: 'sprints' }, opts).focus).toBe('sprints')
    expect(draftToRun({ ...GOOD, type: 'easy', focus: 'sprints' }, opts).focus).toBeUndefined()
  })
})
