import { describe, expect, it } from 'vitest'
import { initialsOf, startsWith } from './findRunner'

describe('finding a runner', () => {
  it('matches the start of any word, whatever the case and accents', () => {
    expect(startsWith('z', 'Zeno')).toBe(true)
    expect(startsWith('ze', 'Zuzana')).toBe(false)
    expect(startsWith('sar', 'Šárka')).toBe(true)
    expect(startsWith('nov', 'Jan', 'Jan Novák')).toBe(true)
    expect(startsWith('ovak', 'Jan Novák')).toBe(false)
    expect(startsWith('  ', 'Anyone')).toBe(true)
  })
  it('lists only the letters in use, with everything else last', () => {
    expect(initialsOf(['Zeno', '42runs', 'Šárka', 'Alma', 'zuzana'])).toEqual(['A', 'S', 'Z', '#'])
  })
})
