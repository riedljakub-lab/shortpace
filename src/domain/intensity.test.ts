import { describe, expect, it } from 'vitest'
import { intensityOf, intensityName, personalMaxHr } from './intensity'

describe('personal max heart rate', () => {
  it('starts from the age formula', () => {
    expect(personalMaxHr(40, [])).toBe(180) // 208 − 28
    expect(personalMaxHr(37, [])).toBe(182) // 182.1
  })
  it('a higher recorded peak wins, a lower one does not', () => {
    expect(personalMaxHr(40, [{ maxHeartRate: 191 }, { maxHeartRate: 150 }])).toBe(191)
    expect(personalMaxHr(40, [{ maxHeartRate: 160 }])).toBe(180)
  })
  it('ignores peaks more than 20 above the formula', () => {
    expect(personalMaxHr(40, [{ maxHeartRate: 200 }])).toBe(200)
    expect(personalMaxHr(40, [{ maxHeartRate: 201 }])).toBe(180)
  })
})

describe('intensity', () => {
  const at = (avgHeartRate?: number, maxHeartRate?: number, max = 200) =>
    intensityOf({ avgHeartRate, maxHeartRate }, max)
  it('every border belongs to the higher level', () => {
    expect([119, 120, 139, 140, 159, 160, 179, 180].map((a) => at(a))).toEqual([
      1, 2, 2, 3, 3, 4, 4, 5,
    ])
  })
  it('a peak of 95% lifts one level, and 5 stays 5', () => {
    expect(at(130, 189)).toBe(2)
    expect(at(130, 190)).toBe(3)
    expect(at(185, 199)).toBe(5)
  })
  it('a sensor spike above your max never lifts', () => {
    expect(at(130, 201)).toBe(2)
  })
  it('says nothing without an average, or with an impossible one', () => {
    expect(at(undefined, 190)).toBeNull()
    expect(at(221)).toBeNull()
  })
  it('has the five names', () => {
    expect([1, 2, 3, 4, 5].map((n) => intensityName(n as 1))).toEqual([
      'Recovery',
      'Endurance',
      'Tempo',
      'Threshold',
      'Extreme',
    ])
  })
})
