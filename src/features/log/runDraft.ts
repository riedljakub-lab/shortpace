// The "Log a run" form while it's being filled in, plus its validation.
import { LOG_LIMITS as L } from '../../config/logRules'
import { RUN_FOCUS_IDS, RUN_TYPE_IDS, type RunFocus, type RunType } from '../../config/runTypes'
import { isCalendarDate, isIsoDate } from '../../domain/dates'
import { formatPace, paceFromTime, parseDuration, parseKm, parsePace } from '../../domain/pace'
import { intensityOf, personalMaxHr } from '../../domain/intensity'
import type { Run } from '../../domain/types'

export interface RunDraft {
  date: string
  distanceKm: string
  duration: string
  type: RunType
  /** Fast runs only; '' = not said. */
  focus: RunFocus | ''
  /** '1'…'5' as the form shows it, or '' until chosen. Saved as 2, 4, 6, 8, 10. */
  effort: string
  avgHeartRate: string
  maxHeartRate: string
  /** Metres up, or ''. Empty = unknown, 0 = flat. */
  climbM: string
  notes: string
  /** Optional, e.g. "5:31, 5:28, 5:40". */
  splits: string
}

export type RunDraftErrors = Partial<Record<keyof RunDraft, string>>

export function emptyRunDraft(today: string): RunDraft {
  return {
    date: today,
    distanceKm: '',
    duration: '',
    type: 'easy',
    focus: '',
    effort: '',
    avgHeartRate: '',
    maxHeartRate: '',
    climbM: '',
    notes: '',
    splits: '',
  }
}

/**
 * The form, started from a planned run ("Did it" on the plan):
 * `?date=2026-12-03&km=8&min=45&type=fast&focus=hills`. The plan's minutes fill the time, so a run
 * that went as planned is one tap. Anything odd is ignored rather than trusted: a bad or future
 * date becomes today, an impossible distance or time stays empty, an unknown type stays Easy.
 */
export function prefilledRunDraft(params: URLSearchParams, today: string): RunDraft {
  const draft = emptyRunDraft(today)
  const date = params.get('date') ?? ''
  if (isCalendarDate(date) && date <= today) draft.date = date
  const km = parseKm(params.get('km') ?? '')
  if (km && km <= L.maxDistanceKm) draft.distanceKm = String(km)
  const type = params.get('type')
  if (RUN_TYPE_IDS.some((t) => t === type)) draft.type = type as RunType
  const focus = params.get('focus')
  if (draft.type === 'fast' && RUN_FOCUS_IDS.some((f) => f === focus))
    draft.focus = focus as RunFocus
  const min = Number(params.get('min'))
  if (Number.isInteger(min) && min > 0 && min < 24 * 60) draft.duration = minutesText(min)
  // Planned and done: effort as the type usually feels, so Done needs no extra tap.
  if (draft.distanceKm && draft.duration) draft.effort = String(DEFAULT_EFFORT[draft.type])
  return draft
}

/** The form's 1–5 effort → stored 1–10 (`effortOf5` in config/runTypes goes back). */
export const effortToStored = (five: number) => five * 2
/** On the 1–5 scale. Kept under 4 for easy and long runs: 4+ is what triggers rest-day advice. */
export const DEFAULT_EFFORT: Record<RunType, number> = { easy: 2, long: 3, fast: 4, race: 5 }

/** 45 → "45:00", 90 → "1:30:00". */
export function minutesText(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:00` : `${m}:00`
}

/** "5:31, 5:28; 5:40" → [331, 328, 340]. Commas, semicolons or spaces. null if any part is invalid. */
export function parseSplits(text: string): number[] | null {
  const parts = text
    .split(/[,;\s]+/)
    .map((p) => p.trim())
    .filter(Boolean)
  const splits = parts.map(parsePace)
  return splits.every((s): s is number => s !== null) ? splits : null
}

/** Pace to show while typing, or null until distance and time make sense. */
export function livePace(d: RunDraft): number | null {
  const km = parseKm(d.distanceKm)
  const sec = parseDuration(d.duration)
  return km && sec ? paceFromTime(sec, km) : null
}

/** Intensity to show while typing, or null until the beats make sense. */
export function liveIntensity(d: RunDraft, age: number, runs: readonly Run[], today: string) {
  const e = validateRunDraft(d, today)
  if (!d.avgHeartRate.trim() || e.avgHeartRate || e.maxHeartRate) return null
  const beats = {
    avgHeartRate: Number(d.avgHeartRate.trim()),
    maxHeartRate: d.maxHeartRate.trim() ? Number(d.maxHeartRate.trim()) : undefined,
  }
  return intensityOf(beats, personalMaxHr(age, [...runs, beats]))
}

/** Error message per field. Empty object = ready to save. */
export function validateRunDraft(d: RunDraft, today: string): RunDraftErrors {
  const e: RunDraftErrors = {}

  if (!isIsoDate(d.date)) e.date = 'Pick the date of your run.'
  else if (d.date > today) e.date = 'That date is in the future. Log runs after you’ve done them.'

  const km = parseKm(d.distanceKm)
  if (km === null || km <= 0 || km > L.maxDistanceKm) {
    e.distanceKm = 'Enter the distance in km, like 8 or 8.5.'
  }

  const sec = parseDuration(d.duration)
  if (sec === null || sec <= 0) {
    e.duration = 'Enter the time as mm:ss or h:mm:ss, like 45:10 or 1:02:30.'
  } else if (km && !e.distanceKm) {
    const pace = paceFromTime(sec, km)
    if (pace < L.fastestPaceSecPerKm) {
      e.duration = `That’s ${formatPace(pace)} /km, faster than any world record. Check the distance and time.`
    } else if (pace > L.slowestPaceSecPerKm) {
      e.duration = `That’s ${formatPace(pace)} /km, slower than walking. Check the distance and time.`
    }
  }

  if (!/^[1-5]$/.test(d.effort)) e.effort = 'Rate how hard it felt, from 1 to 5.'

  if (d.avgHeartRate.trim() !== '') {
    const hr = Number(d.avgHeartRate.trim())
    if (!Number.isInteger(hr) || hr < L.minHeartRate || hr > L.maxHeartRate) {
      e.avgHeartRate = 'Enter beats per minute as a whole number, like 150, or leave it empty.'
    }
  }

  if (d.maxHeartRate.trim() !== '') {
    const peak = Number(d.maxHeartRate.trim())
    if (!Number.isInteger(peak) || peak < L.minHeartRate || peak > L.maxHeartRate) {
      e.maxHeartRate = 'Enter beats per minute as a whole number, like 175, or leave it empty.'
    } else if (!e.avgHeartRate && peak < Number(d.avgHeartRate.trim())) {
      e.maxHeartRate = 'The highest can’t be below the average. Check both numbers.'
    }
  }

  const climb = d.climbM.trim()
  if (climb !== '' && (!/^\d{1,5}$/.test(climb) || Number(climb) > L.maxClimbM)) {
    e.climbM = 'Enter metres as a whole number, like 120, or leave it empty.'
  }

  if (d.notes.length > L.maxNotesLength) {
    e.notes = `Keep notes under ${L.maxNotesLength} characters.`
  }

  if (d.splits.trim() !== '') {
    const splits = parseSplits(d.splits)
    if (!splits) {
      e.splits = 'Enter each km as m:ss, separated by commas, like 5:31, 5:28, 5:40.'
    } else if (km && splits.length > Math.ceil(km)) {
      e.splits = `That’s ${splits.length} splits for a ${km} km run. Enter one per km.`
    }
  }

  return e
}

/** Turns a valid draft into a Run. Throws if it isn't valid. */
export function draftToRun(d: RunDraft, opts: { id: string; now: Date; today: string }): Run {
  const km = parseKm(d.distanceKm)
  const sec = parseDuration(d.duration)
  if (Object.keys(validateRunDraft(d, opts.today)).length > 0 || km === null || sec === null) {
    throw new Error('Run is not valid')
  }
  const run: Run = {
    id: opts.id,
    date: d.date,
    distanceKm: km,
    durationSec: sec,
    type: d.type,
    effort: effortToStored(Number(d.effort)),
    source: 'manual',
    createdAt: opts.now.toISOString(),
  }
  if (d.avgHeartRate.trim()) run.avgHeartRate = Number(d.avgHeartRate.trim())
  if (d.maxHeartRate.trim()) run.maxHeartRate = Number(d.maxHeartRate.trim())
  if (d.climbM.trim()) run.elevationGainM = Number(d.climbM.trim())
  if (d.notes.trim()) run.notes = d.notes.trim()
  if (d.type === 'fast' && d.focus) run.focus = d.focus
  const splits = d.splits.trim() ? parseSplits(d.splits) : null
  if (splits?.length) run.splitsSecPerKm = splits
  return run
}

/** Random id for a new run. */
export function newRunId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ?? `run-${Date.now()}-${Math.random().toString(36).slice(2)}`
  )
}
