// A session template from the coach's library: written once, put on any runner's day later.
import type { LabelId } from '../config/runTypes'
import { parseKm } from './pace'

/** A run label, or a day of strength or rest. */
export type TagId = LabelId | 'strength' | 'rest'

export interface SessionTemplate {
  id: string
  tag: TagId
  title: string
  detail: string
  targetKm?: number
  targetMin?: number
  /** Heart-rate range in beats per minute. Either end may be missing. */
  hrMin?: number
  hrMax?: number
  /** Climb in metres. */
  upM?: number
}

export type TemplateEdit = Omit<SessionTemplate, 'id'>

/** What the form holds: text, as typed. */
export interface TemplateDraft {
  tag: TagId
  title: string
  detail: string
  km: string
  min: string
  hrMin: string
  hrMax: string
  upM: string
}
export type TemplateErrors = Partial<Record<keyof TemplateDraft, string>>

export const TEMPLATE_LIMITS = {
  title: 80,
  detail: 1000,
  km: 300,
  min: 1440,
  hr: [30, 250],
  upM: 10000,
  /** The database refuses more. */
  count: 200,
} as const

/** Rest and strength have no numbers: the note says what to do. */
export const hasTargets = (tag: TagId) => tag !== 'rest' && tag !== 'strength'

const text = (n: number | undefined) => (n === undefined ? '' : String(n))

export function templateDraft(t: SessionTemplate | null): TemplateDraft {
  return {
    tag: t?.tag ?? 'zone2',
    title: t?.title ?? '',
    detail: t?.detail ?? '',
    km: text(t?.targetKm),
    min: text(t?.targetMin),
    hrMin: text(t?.hrMin),
    hrMax: text(t?.hrMax),
    upM: text(t?.upM),
  }
}

/** Any number filled in: then the targets start open. */
export const hasAnyTarget = (d: TemplateDraft) =>
  [d.km, d.min, d.hrMin, d.hrMax, d.upM].some((v) => v.trim() !== '')

const kmOf = (value: string) => {
  const km = parseKm(value)
  return km === null ? null : Math.round(km * 100) / 100
}
const whole = (value: string) => (/^\d{1,5}$/.test(value.trim()) ? Number(value.trim()) : null)

export function validateTemplate(d: TemplateDraft): TemplateErrors {
  const e: TemplateErrors = {}
  const title = d.title.trim().length
  if (title < 1 || title > TEMPLATE_LIMITS.title) e.title = 'Enter a name of up to 80 characters.'
  if (d.detail.trim().length > TEMPLATE_LIMITS.detail)
    e.detail = 'Keep the note under 1000 characters.'
  if (!hasTargets(d.tag)) return e
  const km = kmOf(d.km)
  if (d.km.trim() && (km === null || km <= 0 || km > TEMPLATE_LIMITS.km)) {
    e.km = 'Enter km like 8 or 8.5, or leave it empty.'
  }
  const min = whole(d.min)
  if (d.min.trim() && (min === null || min < 1 || min > TEMPLATE_LIMITS.min)) {
    e.min = 'Enter whole minutes, like 45, or leave it empty.'
  }
  return { ...e, ...validateEffort(d) }
}

type EffortDraft = Pick<TemplateDraft, 'hrMin' | 'hrMax' | 'upM'>

/** Heart-rate range and climb, as typed. Shared with the coach's day editor. */
export function validateEffort(d: EffortDraft): Partial<Record<keyof EffortDraft, string>> {
  const e: Partial<Record<keyof EffortDraft, string>> = {}
  const [low, high] = TEMPLATE_LIMITS.hr
  const hrOk = (v: string) => {
    const n = whole(v)
    return n !== null && n >= low && n <= high ? n : null
  }
  const hrLow = hrOk(d.hrMin)
  const hrHigh = hrOk(d.hrMax)
  if (d.hrMin.trim() && hrLow === null)
    e.hrMin = `Enter beats per minute between ${low} and ${high}.`
  if (d.hrMax.trim() && hrHigh === null)
    e.hrMax = `Enter beats per minute between ${low} and ${high}.`
  if (hrLow !== null && hrHigh !== null && hrLow > hrHigh) {
    e.hrMax = 'The top of the range must be at least the bottom.'
  }
  const up = whole(d.upM)
  if (d.upM.trim() && (up === null || up < 1 || up > TEMPLATE_LIMITS.upM)) {
    e.upM = 'Enter whole metres, like 300, or leave it empty.'
  }
  return e
}

/** The numbers of a checked range and climb; empty ones are left out. */
export function effortOfDraft(d: EffortDraft): { hrMin?: number; hrMax?: number; upM?: number } {
  const out: { hrMin?: number; hrMax?: number; upM?: number } = {}
  for (const key of ['hrMin', 'hrMax', 'upM'] as const) {
    const n = whole(d[key])
    if (d[key].trim() && n !== null) out[key] = n
  }
  return out
}

/** Call only after validateTemplate found nothing. Rest and strength lose any numbers. */
export function draftToTemplate(d: TemplateDraft): TemplateEdit {
  const t: TemplateEdit = { tag: d.tag, title: d.title.trim(), detail: d.detail.trim() }
  if (!hasTargets(d.tag)) return t
  const km = kmOf(d.km)
  if (d.km.trim() && km !== null) t.targetKm = km
  const min = whole(d.min)
  if (d.min.trim() && min !== null) t.targetMin = min
  Object.assign(t, effortOfDraft(d))
  return t
}

/** "120–140 bpm", "from 120 bpm", "up to 140 bpm", or ''. */
export function hrText(t: { hrMin?: number; hrMax?: number }): string {
  if (t.hrMin !== undefined && t.hrMax !== undefined) return `${t.hrMin}–${t.hrMax} bpm`
  if (t.hrMin !== undefined) return `from ${t.hrMin} bpm`
  return t.hrMax !== undefined ? `up to ${t.hrMax} bpm` : ''
}

/** "8 km · 45 min · 120–140 bpm · 300 m up", for the library list. */
export function targetsText(t: TemplateEdit): string {
  return [
    t.targetKm !== undefined ? `${t.targetKm} km` : '',
    t.targetMin !== undefined ? `${t.targetMin} min` : '',
    hrText(t),
    t.upM !== undefined ? `${t.upM} m up` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}
