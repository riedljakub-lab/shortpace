import { addDays, mondayOf } from './dates'
import { addMonths } from './range'

/** The Mondays of every week that touches a month, given its first day. */
export function weeksOfMonth(month: string): string[] {
  const last = addDays(addMonths(month, 1), -1)
  const mondays: string[] = []
  for (let m = mondayOf(month); m <= last; m = addDays(m, 7)) mondays.push(m)
  return mondays
}
