import { describe, expect, it } from 'vitest'
import { FAMILIES, FAMILY_LINES, MOMENTS } from '../config/familyVoice'
import { RUNNERS } from '../config/runners'
import { familyLine, familyOf } from './familyVoice'

// Brands the app must never name (product brief: no real brands).
const BRANDS =
  /nike|adidas|asics|hoka|brooks|garmin|strava|coros|polar|suunto|utmb|parkrun|peloton|saucony|salomon|on running/i

describe('family voice', () => {
  it('puts every runner in a family, and every family has runners', () => {
    for (const r of RUNNERS) expect(FAMILIES.map((f) => f.id)).toContain(r.family)
    for (const f of FAMILIES) expect(RUNNERS.some((r) => r.family === f.id)).toBe(true)
    expect(familyOf('trail-runner')).toBe('trail')
    expect(familyOf('marathon')).toBe('road')
    expect(familyOf('gym-girlie')).toBe('gym')
    expect(familyOf('dog-runner')).toBe('fun')
  })

  it('has 3 different lines per moment, calm and brand-free', () => {
    for (const f of FAMILIES)
      for (const m of MOMENTS) {
        const lines = FAMILY_LINES[f.id][m]
        expect(lines).toHaveLength(3)
        expect(new Set(lines).size).toBe(3)
        for (const line of lines) {
          expect(line).not.toMatch(/!/)
          expect(line).not.toMatch(BRANDS)
          expect(line.trim()).toBe(line)
        }
      }
  })

  it('picks the same line for the same seed, and uses all of them', () => {
    expect(familyLine('ultra', 'afterRun', 'run-42')).toBe(
      familyLine('ultra', 'afterRun', 'run-42'),
    )
    expect(FAMILY_LINES.trail.afterRun).toContain(familyLine('ultra', 'afterRun', 'run-42'))
    const seen = new Set(
      Array.from({ length: 30 }, (_, i) => familyLine('costume', 'levelUp', i + 1)),
    )
    expect(seen).toEqual(new Set(FAMILY_LINES.fun.levelUp))
  })

  it('speaks in the family voice of the runner', () => {
    expect(FAMILY_LINES.gym.emptyRange).toContain(
      familyLine('sprinter', 'emptyRange', '2026-12-05'),
    )
    expect(FAMILY_LINES.road.emptyRange).toContain(
      familyLine('data-nerd', 'emptyRange', '2026-12-05'),
    )
  })
})
