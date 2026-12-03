import { describe, expect, it } from 'vitest'
import { RUNNERS } from '../config/runners'
import { pixelRunner, shortsRows } from './pixelRunner'

describe('pixel runners', () => {
  it('shorts lose one row per level, 11 rows at level 1 and 2 at level 10', () => {
    expect(shortsRows(1)).toBe(11)
    expect(shortsRows(5)).toBe(7)
    expect(shortsRows(10)).toBe(2)
    expect(shortsRows(0)).toBe(11)
    expect(shortsRows(14)).toBe(2)
  })

  it('every runner fills its whole 32×48 scene and stays inside it', () => {
    for (const r of RUNNERS) {
      const px = new Set<string>()
      for (const p of pixelRunner(r.look, 4)) {
        expect(p.x).toBeGreaterThanOrEqual(0)
        expect(p.x + p.w).toBeLessThanOrEqual(32)
        expect(p.y).toBeLessThan(48)
        for (let i = 0; i < p.w; i++) px.add(`${p.x + i},${p.y}`)
      }
      expect(px.size, r.id).toBe(32 * 48)
    }
  })

  it('a higher level shows more leg: fewer shorts pixels', () => {
    const shorts = (level: number) =>
      pixelRunner(RUNNERS[0].look, level)
        .filter((p) => p.fill === RUNNERS[0].look.shorts)
        .reduce((n, p) => n + p.w, 0)
    expect(shorts(10)).toBeLessThan(shorts(5))
    expect(shorts(5)).toBeLessThan(shorts(1))
  })
})
