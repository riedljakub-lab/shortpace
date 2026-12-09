import { describe, expect, it } from 'vitest'
import { BADGES } from '../config/badges'
import { BADGE_ICONS, BADGE_PIXELS, PALETTE_LETTERS, pixelBadge } from './pixelBadges'

describe('pixel badges', () => {
  it('every badge has its own 16×16 picture in known colours', () => {
    const seen = new Set<string>()
    for (const b of BADGES) {
      const rows = BADGE_ICONS[b.id]
      expect(rows, b.id).toHaveLength(BADGE_PIXELS)
      for (const row of rows) {
        expect(row, b.id).toHaveLength(BADGE_PIXELS)
        for (const c of row) expect(['.', ...PALETTE_LETTERS], b.id).toContain(c)
      }
      seen.add(rows.join('\n'))
    }
    expect(seen.size).toBe(BADGES.length)
  })

  it('locked badges are grey, earned ones in colour', () => {
    const fills = (earned: boolean) => new Set(pixelBadge('run-5k', earned).map((r) => r.fill))
    expect(fills(false)).toEqual(new Set(['#a3aaa4', '#eceee9']))
    expect(fills(true).size).toBeGreaterThan(2)
  })

  it('joins neighbouring pixels of one colour into one rectangle', () => {
    const rects = pixelBadge('week-1', true)
    expect(rects.find((r) => r.y === 2)).toMatchObject({ x: 1, w: 14 })
    const pixels = rects.reduce((s, r) => s + r.w, 0)
    const painted = BADGE_ICONS['week-1'].join('').replaceAll('.', '').length
    expect(pixels).toBe(painted)
  })
})
