import { describe, expect, it } from 'vitest'
import { fromLabel, labelOf, runLabel, SESSION_LABELS } from './runTypes'

describe('session labels', () => {
  it('survives a round trip through what is saved', () => {
    for (const { id } of SESSION_LABELS) expect(labelOf(fromLabel(id))).toBe(id)
  })

  it('files old runs under the five labels', () => {
    expect(runLabel({ type: 'race' })).toBe('Long')
    expect(runLabel({ type: 'fast' })).toBe('Intervals')
    expect(runLabel({ type: 'easy' })).toBe('Zone 2')
  })
})
