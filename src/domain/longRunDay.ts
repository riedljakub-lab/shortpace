import { sortWeekdays, type Weekday } from './dates'

/** Nobody is asked: Sunday, else Saturday, else your last run day. */
export function suggestLongRunDay(days: readonly Weekday[]): Weekday | null {
  if (days.includes('sun')) return 'sun'
  if (days.includes('sat')) return 'sat'
  return sortWeekdays([...days]).at(-1) ?? null
}
