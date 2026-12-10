// The Dashboard's time range, stock-app style: 1M … All. Pure functions: which runs fall in the
// range, and how finely to group them so a long range stays readable.
import { addDays, daysBetween, mondayOf } from './dates'
import type { Run } from './types'

export const RANGES = [
  { id: '1m', label: '1M', name: '1 month' },
  { id: '3m', label: '3M', name: '3 months' },
  { id: '6m', label: '6M', name: '6 months' },
  { id: 'ytd', label: 'YTD', name: 'Year to date' },
  { id: '1y', label: '1Y', name: '1 year' },
  { id: '2y', label: '2Y', name: '2 years' },
  { id: '5y', label: '5Y', name: '5 years' },
  { id: 'all', label: 'All', name: 'All time' },
] as const
export type RangeId = (typeof RANGES)[number]['id']
export const DEFAULT_RANGE: RangeId = '3m'

/** Anything else in the address falls back to 3M. */
export function parseRange(value: string | null | undefined): RangeId {
  return RANGES.find((r) => r.id === value)?.id ?? DEFAULT_RANGE
}

/** The same day `months` earlier or later; the 31st becomes the month's last day. */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number]
  const total = y * 12 + (m - 1) + months
  const year = Math.floor(total / 12)
  const month = (total % 12) + 1
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${year}-${pad(month)}-${pad(Math.min(d, lastDay))}`
}

const MONTHS: Partial<Record<RangeId, number>> = {
  '1m': 1,
  '3m': 3,
  '6m': 6,
  '1y': 12,
  '2y': 24,
  '5y': 60,
}

/** First day of the range (inclusive). All starts at your first run, or today with none. */
export function rangeStart(id: RangeId, today: string, runs: readonly Run[]): string {
  if (id === 'ytd') return `${today.slice(0, 4)}-01-01`
  if (id === 'all') {
    const first = runs.reduce<string | null>(
      (a, r) => (a === null || r.date < a ? r.date : a),
      null,
    )
    return first !== null && first < today ? first : today
  }
  return addDays(addMonths(today, -(MONTHS[id] ?? 3)), 1)
}

/** Runs from `start` to `today`, both included. */
export function runsInRange(runs: readonly Run[], start: string, today: string): Run[] {
  return runs.filter((r) => r.date >= start && r.date <= today)
}

export type Bucket = 'run' | 'week' | 'month'

/** Up to 3 months: every run. Up to 2 years: weeks. Longer: months. */
export function bucketFor(start: string, today: string): Bucket {
  const days = daysBetween(start, today)
  if (days <= 92) return 'run'
  if (days <= 731) return 'week'
  return 'month'
}

export type Period = 'week' | 'month' | 'year'

/** The Monday of the week, the 1st of the month or 1 January that `date` falls in. */
export function bucketStart(date: string, bucket: Period): string {
  if (bucket === 'year') return `${date.slice(0, 4)}-01-01`
  return bucket === 'week' ? mondayOf(date) : `${date.slice(0, 7)}-01`
}

/** Every week (or month) from the one holding `start` to the one holding `today`, oldest first. */
export function periodStarts(start: string, today: string, unit: Period): string[] {
  const out: string[] = []
  let p = bucketStart(start, unit)
  while (p <= today) {
    out.push(p)
    p = unit === 'week' ? addDays(p, 7) : addMonths(p, unit === 'year' ? 12 : 1)
  }
  return out
}

/** Last day of the week or month that starts on `periodStart`. */
export function periodEnd(periodStart: string, unit: Period): string {
  if (unit === 'week') return addDays(periodStart, 6)
  return addDays(addMonths(periodStart, unit === 'year' ? 12 : 1), -1)
}
