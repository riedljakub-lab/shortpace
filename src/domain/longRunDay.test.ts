import { expect, it } from 'vitest'
import { suggestLongRunDay } from './longRunDay'

it('picks Sunday, else Saturday, else the last run day', () => {
  expect(suggestLongRunDay(['sat', 'sun', 'mon'])).toBe('sun')
  expect(suggestLongRunDay(['sat', 'tue'])).toBe('sat')
  expect(suggestLongRunDay(['thu', 'mon'])).toBe('thu')
  expect(suggestLongRunDay([])).toBeNull()
})
