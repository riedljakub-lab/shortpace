// Turns parsed CSV rows into runs to import, plus a clear list of what was skipped and why.
import {
  DUPLICATE_TOLERANCE,
  FEET_TO_M,
  MILES_TO_KM,
  type ImportField,
} from '../config/importRules'
import { LOG_LIMITS } from '../config/logRules'
import { formatKm, formatPace, paceFromTime } from '../domain/pace'
import type { Run } from '../domain/types'
import { classifyImported } from './classify'
import {
  isRunActivity,
  parseDateLoose,
  parseDurationLoose,
  parseNumberLoose,
  type ParsedCsv,
} from './csv'

export interface ImportOptions {
  mapping: Partial<Record<ImportField, string>>
  unit: 'km' | 'mi'
}

export interface SkippedRow {
  /** Row number as a spreadsheet shows it (the header is row 1). */
  row: number
  reason: string
}

export interface ImportPlan {
  runs: Run[]
  skipped: SkippedRow[]
}

type Candidate = Omit<Run, 'type' | 'effort'>

function isSameRun(
  a: Pick<Run, 'date' | 'distanceKm' | 'durationSec'>,
  b: Pick<Run, 'date' | 'distanceKm' | 'durationSec'>,
) {
  return (
    a.date === b.date &&
    Math.abs(a.distanceKm - b.distanceKm) <= DUPLICATE_TOLERANCE.km &&
    Math.abs(a.durationSec - b.durationSec) <= DUPLICATE_TOLERANCE.seconds
  )
}

export function buildImport(
  csv: ParsedCsv,
  options: ImportOptions,
  existing: readonly Run[],
  ctx: { today: string; now: Date; newId: () => string; age?: number | null },
): ImportPlan {
  const { mapping } = options
  const get = (row: Record<string, string>, field: ImportField) => {
    const column = mapping[field]
    return column ? (row[column] ?? '').trim() : ''
  }
  const skipped: SkippedRow[] = []
  const accepted: Candidate[] = []

  csv.rows.forEach((row, i) => {
    const rowNumber = i + 2
    const skip = (reason: string) => skipped.push({ row: rowNumber, reason })

    if (mapping.activityType) {
      const activity = get(row, 'activityType')
      if (!isRunActivity(activity)) return skip(`Not a run (${activity || 'no activity type'})`)
    }

    const rawDate = get(row, 'date')
    const date = parseDateLoose(rawDate)
    if (!date) return skip(`Couldn’t read the date “${rawDate}”`)
    if (date > ctx.today) return skip('Date is in the future')

    const rawDistance = get(row, 'distance')
    const distance = parseNumberLoose(rawDistance)
    if (distance === null) return skip(`Couldn’t read the distance “${rawDistance}”`)
    const km = Math.round(distance * (options.unit === 'mi' ? MILES_TO_KM : 1) * 100) / 100
    if (km <= 0 || km > LOG_LIMITS.maxDistanceKm)
      return skip(`Distance looks wrong (${formatKm(km)} km)`)

    const rawTime = get(row, 'duration')
    const seconds = parseDurationLoose(rawTime)
    if (!seconds) return skip(`Couldn’t read the time “${rawTime}”`)

    const pace = paceFromTime(seconds, km)
    if (pace < LOG_LIMITS.fastestPaceSecPerKm || pace > LOG_LIMITS.slowestPaceSecPerKm) {
      return skip(`Pace looks impossible (${formatPace(pace)} /km)`)
    }

    const candidate = { date, distanceKm: km, durationSec: seconds }
    if (existing.some((r) => isSameRun(r, candidate))) return skip('Already in your log')
    if (accepted.some((r) => isSameRun(r, candidate))) return skip('Appears twice in this file')

    const hr = parseNumberLoose(get(row, 'avgHr'))
    const title = get(row, 'title').slice(0, LOG_LIMITS.maxNotesLength)
    const run: Candidate = {
      id: ctx.newId(),
      ...candidate,
      source: 'garmin',
      createdAt: ctx.now.toISOString(),
    }
    if (
      hr !== null &&
      Number.isInteger(hr) &&
      hr >= LOG_LIMITS.minHeartRate &&
      hr <= LOG_LIMITS.maxHeartRate
    ) {
      run.avgHeartRate = hr
    }
    const peak = parseNumberLoose(get(row, 'maxHr'))
    if (
      peak !== null &&
      Number.isInteger(peak) &&
      peak >= Math.max(LOG_LIMITS.minHeartRate, run.avgHeartRate ?? 0) &&
      peak <= LOG_LIMITS.maxHeartRate
    ) {
      run.maxHeartRate = peak
    }
    // "--" or nonsense stays unknown. Unknown is not the same as flat.
    const climb = parseNumberLoose(get(row, 'climb'))
    if (climb !== null) {
      const metres = Math.round(climb * (options.unit === 'mi' ? FEET_TO_M : 1))
      if (metres >= 0 && metres <= LOG_LIMITS.maxClimbM) run.elevationGainM = metres
    }
    if (title) run.notes = title
    accepted.push(run)
  })

  const runs = classifyImported(accepted, ctx.age ?? null, existing)

  return { runs, skipped }
}

/** Groups skip reasons for the report: "Not a run" ×3 (rows 4, 7, 9). */
export function summariseSkipped(
  skipped: readonly SkippedRow[],
): { reason: string; rows: number[] }[] {
  const groups = new Map<string, number[]>()
  for (const s of skipped) {
    const key = s.reason.startsWith('Not a run') ? 'Not a run' : s.reason
    groups.set(key, [...(groups.get(key) ?? []), s.row])
  }
  return [...groups].map(([reason, rows]) => ({ reason, rows }))
}
