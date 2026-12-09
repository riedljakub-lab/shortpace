import type { WeekStatus } from '../../domain/streak'

export function streakText(w: WeekStatus): string {
  if (w.streak > 0) {
    return `${w.streak} complete ${w.streak === 1 ? 'week' : 'weeks'} in a row`
  }
  return w.hadWeeks
    ? 'A new streak starts with your next complete week'
    : 'Your first complete week starts your streak'
}

export function weekText(w: WeekStatus): string {
  return w.planned
    ? `This week: ${w.done} of ${w.planned} run days`
    : `This week: no runs planned${w.done ? `, ${w.done} run days anyway` : ''}`
}
