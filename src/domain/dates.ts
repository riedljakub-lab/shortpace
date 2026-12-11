// Dates are stored as plain local "YYYY-MM-DD" strings: no time zones, easy to read in JSON.

export const WEEKDAYS = [
  { id: 'mon', short: 'Mon', label: 'Monday' },
  { id: 'tue', short: 'Tue', label: 'Tuesday' },
  { id: 'wed', short: 'Wed', label: 'Wednesday' },
  { id: 'thu', short: 'Thu', label: 'Thursday' },
  { id: 'fri', short: 'Fri', label: 'Friday' },
  { id: 'sat', short: 'Sat', label: 'Saturday' },
  { id: 'sun', short: 'Sun', label: 'Sunday' },
] as const

export type Weekday = (typeof WEEKDAYS)[number]['id']
export const WEEKDAY_IDS = WEEKDAYS.map((d) => d.id)

export function weekdayLabel(id: Weekday): string {
  return WEEKDAYS.find((d) => d.id === id)?.label ?? id
}

/** Puts days in calendar order (Mon → Sun). */
export function sortWeekdays(days: readonly Weekday[]): Weekday[] {
  return WEEKDAY_IDS.filter((id) => days.includes(id))
}

export function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

/** A YYYY-MM-DD date that exists in the calendar (no 30 February). */
export function isCalendarDate(value: unknown): value is string {
  if (!isIsoDate(value)) return false
  const [y, m, d] = value.split('-').map(Number) as [number, number, number]
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

/** The ISO week number of the year: week 1 holds the first Thursday. */
export function isoWeek(date: string): number {
  const day = new Date(`${date}T00:00:00Z`)
  // The Thursday of the same week decides which year the week belongs to.
  day.setUTCDate(day.getUTCDate() + 3 - ((day.getUTCDay() + 6) % 7))
  const jan1 = Date.UTC(day.getUTCFullYear(), 0, 1)
  return Math.floor((day.getTime() - jan1) / (7 * 86_400_000)) + 1
}

/** Today's local date as YYYY-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  const toUtc = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
    return Date.UTC(y, m - 1, d)
  }
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000)
}

/** "2026-11-20" → "Fri 20 Nov". */
export function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(y, m - 1, d))
}

/** "30 Nov–6 Dec", or "1–7 Dec" when both days are in the same month. */
export function formatDateRange(first: string, last: string): string {
  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(
      new Date(y, m - 1, d),
    )
  }
  const [a, b] = [fmt(first), fmt(last)]
  const [aDay, aMonth] = a.split(' ')
  return aMonth === b.split(' ')[1] ? `${aDay}–${b}` : `${a}–${b}`
}

function toUtc(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d))
}

/** "2026-11-30" + 2 → "2026-12-02". */
export function addDays(iso: string, days: number): string {
  const date = toUtc(iso)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** Which weekday a date falls on. */
export function weekdayOf(iso: string): Weekday {
  const jsDay = toUtc(iso).getUTCDay() // 0 = Sunday
  return WEEKDAY_IDS[(jsDay + 6) % 7] ?? 'mon'
}

/** The Monday of the week a date is in (weeks run Monday → Sunday). */
export function mondayOf(iso: string): string {
  return addDays(iso, -WEEKDAY_IDS.indexOf(weekdayOf(iso)))
}
