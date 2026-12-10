import { describe, expect, it } from 'vitest'
import { ageCategory, birthYears } from '../domain/ageCategory'
import { parseProfile } from '../storage/profileSchema'
import { SAMPLE_PROFILE } from '../test/fixtures'
import { DEFAULT_LOOK, lookFromOld, runnerName, toLook } from './look'
import { RUNNERS, runnerLook } from './runners'
import { RUNNER_TYPES } from './runnerTypes'

describe('look', () => {
  it('replaces anything unknown, so stored text never reaches the drawing', () => {
    expect(toLook({ runner: 'url(https://evil.test)' })).toEqual(DEFAULT_LOOK)
    expect(toLook({ runner: 'costume' })).toEqual({ runner: 'costume' })
  })
  it('turns every old class into its runner', () => {
    const old = (runnerClass: string, body = 'male') => toLook({ runnerClass, body }).runner
    expect(old('trail-runner')).toBe('trail-runner')
    expect(old('street')).toBe('street')
    expect(old('marathon')).toBe('marathon')
    expect(old('old-shirt')).toBe('old-shirt')
    expect(old('gym', 'male')).toBe('gym-bro')
    expect(old('gym', 'female')).toBe('gym-bro') // the women's variant comes from the profile's sex
    expect(old('king')).toBe(DEFAULT_LOOK.runner)
  })
  it('names the runner', () => {
    expect(runnerName({ runner: 'early-bird' })).toBe('5 a.m. runner')
    expect(runnerName({ runner: 'gym-bro' }, 'women')).toBe('Gym girlie')
    expect(runnerName({ runner: 'gym-bro' }, 'men')).toBe('Gym bro')
    expect(runnerName({ runner: 'old-shirt' }, 'unspecified')).toBe('Old shirt guy')
  })
  it('keeps a stored Gym girlie: she is the gym runner, drawn as women', () => {
    expect(toLook({ runner: 'gym-girlie' })).toEqual({ runner: 'gym-bro' })
  })
  it('draws every runner as women and as men', () => {
    for (const r of RUNNERS) {
      const w = runnerLook(r.id, 'women').look
      const m = runnerLook(r.id, 'men').look
      expect(w.narrow).toBe(true)
      expect(w.beard ?? w.stache).toBeUndefined()
      expect(m.narrow).toBeUndefined()
      expect(w.hair === m.hair && !m.beard && !m.stache, r.id).toBe(false)
    }
  })
  it('every runner points at a real runner type, and old classes stay free', () => {
    const ids: string[] = RUNNER_TYPES.map((t) => t.id)
    for (const r of RUNNERS) expect(ids).toContain(r.runsLike)
    const free = RUNNERS.filter((r) => r.price === 0).map((r) => r.id)
    expect(free).toEqual(
      expect.arrayContaining(['trail-runner', 'street', 'gym-bro', 'marathon', 'old-shirt']),
    )
  })
  it('opens profiles saved before V4', () => {
    expect(lookFromOld('look-5', 'gym-girlie')).toEqual({ runner: 'gym-bro' })
    expect(lookFromOld('look-9', 'gym-girlie')).toBeNull()
    const old = {
      ...SAMPLE_PROFILE,
      look: undefined,
      avatarId: 'look-5',
      persona: 'gym-girlie',
      hasInjury: true,
    }
    const p = parseProfile(old)
    expect(p?.look).toEqual({ runner: 'gym-bro' })
    expect(p).not.toHaveProperty('hasInjury')
    expect(parseProfile({ ...SAMPLE_PROFILE, category: undefined })?.category).toBe('universal')
    expect(p?.goalPaceSecPerKm).toBe(SAMPLE_PROFILE.goalPaceSecPerKm)
  })
})

describe('age category', () => {
  it('uses the lower age', () => {
    const at = (age: number, sex: 'men' | 'women' = 'men') => ageCategory(sex, 2026 - age, 2026)
    expect([18, 34, 35, 39, 40, 99].map((a) => at(a))).toEqual([
      'M18',
      'M18',
      'M35',
      'M35',
      'M40',
      'M90',
    ])
    expect(at(52, 'women')).toBe('W50')
  })
  it('offers only 18 and older', () => {
    expect(birthYears(2026)[0]).toBe(2008)
    expect(birthYears(2026).at(-1)).toBe(1927)
  })
})
