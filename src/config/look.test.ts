import { describe, expect, it } from 'vitest'
import { ageCategory, birthYears } from '../domain/ageCategory'
import { parseProfile } from '../storage/profileSchema'
import { SAMPLE_PROFILE } from '../test/fixtures'
import { DEFAULT_LOOK, describeLook, RUNNER_CLASSES, runnerClassName, toLook } from './look'
import { RUNNER_TYPES } from './runnerTypes'

describe('look', () => {
  it('replaces anything unknown, so stored text never reaches the drawing', () => {
    expect(toLook({ skin: 'url(https://evil.test)', hair: 7, body: null })).toEqual(DEFAULT_LOOK)
    expect(toLook({ skin: 'dark' }).skin).toBe('dark')
  })
  it('names the class by body', () => {
    expect(runnerClassName({ ...DEFAULT_LOOK, body: 'male', runnerClass: 'gym' })).toBe('Gymbro')
    expect(runnerClassName({ ...DEFAULT_LOOK, runnerClass: 'old-shirt' })).toBe('Old shirt girlie')
  })
  it('is described in words', () => {
    expect(describeLook({ ...DEFAULT_LOOK, hair: 'bald', facialHair: 'beard' })).toContain(
      'bald head, beard, tan skin',
    )
  })
  it('every class points at a real runner type', () => {
    const ids: string[] = RUNNER_TYPES.map((t) => t.id)
    for (const c of RUNNER_CLASSES) expect(ids).toContain(c.type)
  })
  it('opens profiles saved before V4', () => {
    const old = {
      ...SAMPLE_PROFILE,
      look: undefined,
      avatarId: 'look-5',
      persona: 'gym-girlie',
      hasInjury: true,
    }
    const p = parseProfile(old)
    expect(p?.look).toMatchObject({ skin: 'dark', hair: 'bun', runnerClass: 'gym' })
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
