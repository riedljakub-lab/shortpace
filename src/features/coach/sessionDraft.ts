import { SESSION_COPY } from '../../config/planRules'
import type { SessionEdit } from '../../data/coachDesk'
import type { PlannedSession, SessionKind } from '../../domain/plan'
import { parseKm } from '../../domain/pace'

export const KINDS: { id: SessionKind; label: string; title: string; detail: string }[] = [
  { id: 'easy', label: 'Easy', ...SESSION_COPY.easy },
  { id: 'long', label: 'Long', ...SESSION_COPY.long },
  { id: 'quality', label: 'Hard', title: 'Hard session', detail: '' },
  { id: 'strength', label: 'Strength', ...SESSION_COPY.strength },
  { id: 'rest', label: 'Rest', ...SESSION_COPY.rest },
]

export interface SessionDraft {
  kind: SessionKind
  title: string
  detail: string
  km: string
  min: string
}
export type SessionErrors = Partial<Record<keyof SessionDraft, string>>

const copyFor = (kind: SessionKind) => KINDS.find((k) => k.id === kind) ?? KINDS[0]

export function sessionDraft(s: PlannedSession | null): SessionDraft {
  const easy = copyFor('easy')
  if (!s)
    return { kind: 'easy', title: easy?.title ?? '', detail: easy?.detail ?? '', km: '', min: '' }
  return {
    kind: s.kind,
    title: s.title,
    detail: s.detail,
    km: s.targetKm === undefined ? '' : String(s.targetKm),
    min: s.targetMin === undefined ? '' : String(s.targetMin),
  }
}

/** A new type brings its usual words, unless the coach has written their own. */
export function withKind(d: SessionDraft, kind: SessionKind, original: SessionDraft): SessionDraft {
  const next = copyFor(kind)
  const untouched = (field: 'title' | 'detail') =>
    d[field] === original[field] || d[field] === copyFor(d.kind)?.[field]
  return {
    ...d,
    kind,
    title: untouched('title') ? (next?.title ?? '') : d.title,
    detail: untouched('detail') ? (next?.detail ?? '') : d.detail,
    ...(kind === 'rest' ? { km: '', min: '' } : {}),
  }
}

/** Two decimals, like the database keeps. */
const kmOf = (text: string) => {
  const km = parseKm(text)
  return km === null ? null : Math.round(km * 100) / 100
}

export function validateSession(d: SessionDraft): SessionErrors {
  const e: SessionErrors = {}
  const title = d.title.trim().length
  if (title < 1 || title > 80) e.title = 'Enter a title of up to 80 characters.'
  if (d.detail.trim().length > 1000) e.detail = 'Keep the description under 1000 characters.'
  const km = kmOf(d.km)
  if (d.km.trim() && (km === null || km <= 0 || km > 300)) {
    e.km = 'Enter km like 8 or 8.5, or leave it empty.'
  }
  const min = d.min.trim()
  if (min && (!/^\d{1,4}$/.test(min) || Number(min) < 1 || Number(min) > 1440)) {
    e.min = 'Enter whole minutes, like 45, or leave it empty.'
  }
  return e
}

export function draftToSession(d: SessionDraft): SessionEdit {
  const session: SessionEdit = { kind: d.kind, title: d.title.trim(), detail: d.detail.trim() }
  const km = kmOf(d.km)
  if (d.km.trim() && km !== null) session.targetKm = km
  if (d.min.trim()) session.targetMin = Number(d.min.trim())
  return session
}
