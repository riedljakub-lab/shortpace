import { describe, expect, it } from 'vitest'
import {
  draftToAccount,
  draftToProfile,
  INITIAL_DRAFT,
  isComplete,
  STEP_IDS,
  validateStep,
  type OnboardingDraft,
} from './draft'
import { DEFAULT_LOOK } from '../../config/look'
import { PRIVACY_VERSION } from '../../config/privacy'
import { sampleRun } from '../../test/fixtures'
import { parseKm } from '../../domain/pace'

const COMPLETE: OnboardingDraft = {
  ...INITIAL_DRAFT,
  nickname: ' Runner ',
  realName: 'Test Runner',
  distanceClass: 'half',
  category: 'universal',
  hasData: false,
  sex: 'men',
  birthYear: 1985,
  email: 'a@b.test',
  password: 'abcdefghi1',
  adult: true,
  consent: true,
  runDays: ['sat', 'tue', 'thu'],
  longestRunKm: '12,5',
  canRun30Min: true,
  ranRegularly3Months: true,
  baselineKind: 'race',
  raceDistance: '10k',
  raceTime: '52:30',
  easyPace: '',
  goalPace: '5:20',
}

describe('validateStep', () => {
  it('blocks every question step of an empty draft', () => {
    for (const step of STEP_IDS.filter((id) => id !== 'check')) {
      expect(Object.keys(validateStep(step, INITIAL_DRAFT)).length, step).toBeGreaterThan(0)
    }
  })

  it('never blocks on the reality check (it only informs)', () => {
    expect(validateStep('check', INITIAL_DRAFT)).toEqual({})
  })

  it('passes every step of a complete draft', () => {
    for (const step of STEP_IDS) expect(validateStep(step, COMPLETE), step).toEqual({})
    expect(isComplete(COMPLETE)).toBe(true)
  })

  it('checks the birth year against the 18+ rule', () => {
    const year = new Date().getFullYear()
    const at = (birthYear: number | null) =>
      validateStep('schedule', { ...COMPLETE, birthYear }).birthYear
    expect(at(null)).toBeDefined()
    expect(at(year - 17)).toBeDefined()
    expect(at(year - 18)).toBeUndefined()
    expect(at(year - 120)).toBeDefined()
  })

  it('checks names, the login and the 18+ box', () => {
    expect(validateStep('runner', { ...COMPLETE, nickname: ' x ' }).nickname).toBeDefined()
    expect(validateStep('runner', { ...COMPLETE, nickname: 'x'.repeat(25) }).nickname).toBeDefined()
    // Without accounts the real name isn't asked, so it can't block anything.
    // The real name is optional; if given, it has the database's limits.
    expect(validateStep('confirm', { ...COMPLETE, realName: '' })).toEqual({})
    expect(validateStep('confirm', { ...COMPLETE, realName: 'A' }).realName).toBeDefined()
    expect(
      validateStep('confirm', { ...COMPLETE, realName: 'x'.repeat(81) }).realName,
    ).toBeDefined()
    const login = (over: object) => validateStep('login', { ...COMPLETE, ...over })
    for (const password of ['short1', 'onlyletters', '1234567890']) {
      expect(login({ password }).password, password).toBeDefined()
    }
    expect(login({ email: 'nope' }).email).toBeDefined()
    expect(login({ email: 'a@b.co', password: 'valid-pass-12' })).toEqual({})
    // The 18+ box belongs to the last step, not to the login.
    expect(login({ adult: false })).toEqual({})
    expect(validateStep('confirm', { ...COMPLETE, adult: false }).consent).toBeDefined()
    expect(validateStep('confirm', { ...COMPLETE, consent: false }).consent).toBeDefined()
    expect(validateStep('confirm', COMPLETE)).toEqual({})
  })

  it('needs at least 2 run days', () => {
    expect(validateStep('schedule', { ...COMPLETE, runDays: ['sat'] }).runDays).toBeDefined()
  })

  it('only asks for the baseline detail that was chosen', () => {
    expect(validateStep('fitness', { ...COMPLETE, raceTime: 'soon' }).raceTime).toBeDefined()
    const easy = { ...COMPLETE, baselineKind: 'easyPace' as const, raceTime: '' }
    expect(validateStep('fitness', { ...easy, easyPace: '6:45' })).toEqual({})
    expect(validateStep('fitness', { ...easy, easyPace: '645' }).easyPace).toBeDefined()
    expect(validateStep('fitness', { ...COMPLETE, baselineKind: 'unknown', raceTime: '' })).toEqual(
      {},
    )
  })

  it('catches impossible goal paces as typos', () => {
    expect(validateStep('goal', { ...COMPLETE, goalPace: '1:59' }).goalPace).toBeDefined()
    expect(validateStep('goal', { ...COMPLETE, goalPace: '15:01' }).goalPace).toBeDefined()
    expect(validateStep('goal', { ...COMPLETE, goalPace: '2:50' }).goalPace).toBeUndefined()
  })

  it('accepts 0 km for "haven\'t run yet"', () => {
    expect(validateStep('fitness', { ...COMPLETE, longestRunKm: '0' }).longestRunKm).toBeUndefined()
  })
})

describe('parseKm', () => {
  it('reads dot or comma decimals', () => {
    expect(parseKm('7.5')).toBe(7.5)
    expect(parseKm('7,5')).toBe(7.5)
    expect(parseKm(' 10 ')).toBe(10)
    expect(parseKm('-3')).toBeNull()
    expect(parseKm('ten')).toBeNull()
  })
})

describe('draftToProfile', () => {
  const now = new Date(2026, 10, 21, 9, 30)

  it('converts text answers into a clean profile', () => {
    expect(draftToProfile(COMPLETE, now)).toEqual({
      look: DEFAULT_LOOK,
      distanceClass: 'half',
      category: 'universal',
      classChosenOn: '2026-11-21',
      sex: 'men',
      age: 41,
      runDays: ['tue', 'thu', 'sat'],
      longRunDay: 'sat',
      longestRunKm30d: 12.5,
      canRun30Min: true,
      ranRegularly3Months: true,
      baseline: { kind: 'race', distance: '10k', timeSec: 3150 },
      goalPaceSecPerKm: 320,
      createdAt: now.toISOString(),
    })
  })

  it('stores the easy-pace and unknown baselines', () => {
    expect(
      draftToProfile({ ...COMPLETE, baselineKind: 'easyPace', easyPace: '6:45' }, now).baseline,
    ).toEqual({ kind: 'easyPace', secPerKm: 405 })
    expect(draftToProfile({ ...COMPLETE, baselineKind: 'unknown' }, now).baseline).toEqual({
      kind: 'unknown',
    })
  })

  it('refuses an incomplete draft', () => {
    expect(() => draftToProfile(INITIAL_DRAFT, now)).toThrow()
  })

  it('needs no real name: a profile never holds one, only an account does', () => {
    expect(() => draftToProfile({ ...COMPLETE, realName: '' }, now)).not.toThrow()
    expect(draftToAccount({ ...COMPLETE, realName: '  ' }).real_name).toBe('')
  })
})

describe('draftToAccount', () => {
  it('carries the answers but never the email or password', () => {
    const account = draftToAccount({ ...COMPLETE, isCoach: true })
    expect(account).toMatchObject({
      nickname: 'Runner',
      is_coach: true,
      adult: true,
      consent: PRIVACY_VERSION,
      avatar: { runner: INITIAL_DRAFT.look.runner },
      runner: { birth_year: 1985, sex: 'men', run_days: ['tue', 'thu', 'sat'] },
    })
    expect(JSON.stringify(account)).not.toMatch(/a@b\.test|abcdefghi1/)
  })
  it('sends no consent unless the box was ticked', () => {
    expect(draftToAccount({ ...COMPLETE, consent: false }).consent).toBeNull()
  })
  it('notes whether the goal is realistic', () => {
    const status = (over: object) => draftToAccount({ ...COMPLETE, ...over }).runner.goal_status
    expect(status({ goalPace: '7:00' })).toBe('realistic')
    expect(status({ goalPace: '3:00' })).toBe('over-ambitious')
    expect(status({ baselineKind: 'unknown' })).toBe('unchecked')
  })
})

describe('the race category', () => {
  it('needs the race category in step 1, and nowhere else', () => {
    expect(INITIAL_DRAFT.sex).toBeNull()
    expect(validateStep('runner', { ...COMPLETE, sex: null }).sex).toBeDefined()
    expect(validateStep('goal', { ...COMPLETE, sex: null })).toEqual({})
  })
  it('picks the long-run day itself', () => {
    expect(draftToAccount({ ...COMPLETE, runDays: ['mon', 'sun'] }).runner.long_run_day).toBe('sun')
  })
  it('judges the file’s runs with the age as it is at the end', () => {
    const d = { ...COMPLETE, hasData: true }
    d.runs = [
      sampleRun({
        notes: 'Run',
        distanceKm: 5,
        elevationGainM: 0,
        avgHeartRate: 140,
        type: 'race',
      }),
    ]
    const now = new Date(2026, 10, 30)
    const type = (birthYear: number) => draftToAccount({ ...d, birthYear }, now).runs[0]?.type
    expect(type(2000)).toBe('easy') // max 190: 74%
    expect(type(1960)).toBe('fast') // max 162: 86%
  })
})
