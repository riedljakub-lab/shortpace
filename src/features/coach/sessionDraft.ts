import { SESSION_COPY } from '../../config/planRules'
import { fromLabel, type PlanFocus } from '../../config/runTypes'
import type { TagId } from '../../ui/RunTag'
import { sessionTag } from '../plan/sessionText'
import type { SessionEdit } from '../../data/coachDesk'
import type { PlannedSession, SessionKind } from '../../domain/plan'
import { parseKm } from '../../domain/pace'
import {
  effortOfDraft,
  validateEffort,
  type SessionTemplate,
  type TemplateEdit,
} from '../../domain/template'

/** What the coach picks from, and the words each one starts with. */
const TAGS: Record<TagId, { title: string; detail: string }> = {
  zone2: SESSION_COPY.easy,
  long: SESSION_COPY.long,
  intervals: { title: 'Intervals', detail: '' },
  hills: { title: 'Hill repeats', detail: '' },
  sprints: { title: 'Sprints', detail: '' },
  race: { title: 'Race', detail: '' },
  strength: SESSION_COPY.strength,
  rest: SESSION_COPY.rest,
}
export type CoachTag = keyof typeof TAGS
export const TAG_IDS = Object.keys(TAGS) as CoachTag[]

export interface SessionDraft {
  kind: SessionKind
  title: string
  detail: string
  km: string
  min: string
  /** Hard sessions only: what the runner will log it as. */
  focus: PlanFocus | ''
  hrMin: string
  hrMax: string
  upM: string
}
export type SessionErrors = Partial<Record<keyof SessionDraft, string>>

export const draftTag = (d: SessionDraft) =>
  sessionTag({ kind: d.kind, focus: d.focus || undefined } as PlannedSession) as CoachTag

const text = (n: number | undefined) => (n === undefined ? '' : String(n))

export function sessionDraft(s: PlannedSession | null): SessionDraft {
  if (!s) {
    return {
      kind: 'easy',
      ...TAGS.zone2,
      km: '',
      min: '',
      focus: '',
      hrMin: '',
      hrMax: '',
      upM: '',
    }
  }
  return {
    kind: s.kind,
    title: s.title,
    detail: s.detail,
    km: text(s.targetKm),
    min: text(s.targetMin),
    focus: s.focus ?? '',
    hrMin: text(s.hrMin),
    hrMax: text(s.hrMax),
    upM: text(s.upM),
  }
}

/** The note is the coach's own, not the words that come with the label. */
export const ownNote = (d: SessionDraft) =>
  d.detail.trim() !== '' && d.detail !== TAGS[draftTag(d)].detail

/** Without a note of their own, the label's usual words. */
export const withoutNote = (d: SessionDraft) => TAGS[draftTag(d)].detail

/** Rest and strength have no numbers: the note says what to do. */
export const hasNumbers = (kind: SessionKind) => kind !== 'rest' && kind !== 'strength'

/** A new label brings its usual words, unless the coach has written their own. */
export function withTag(d: SessionDraft, tag: CoachTag, original: SessionDraft): SessionDraft {
  const run = tag === 'strength' || tag === 'rest' ? null : fromLabel(tag)
  // A race is planned as a hard session with the focus race: it counts as a run day like one.
  const kind: SessionKind = !run
    ? (tag as 'strength' | 'rest')
    : run.type === 'fast' || run.type === 'race'
      ? 'quality'
      : run.type === 'long'
        ? 'long'
        : 'easy'
  const untouched = (field: 'title' | 'detail') =>
    d[field] === original[field] || d[field] === TAGS[draftTag(d)][field]
  return {
    ...d,
    kind,
    focus: tag === 'race' ? 'race' : (run?.focus ?? ''),
    title: untouched('title') ? TAGS[tag].title : d.title,
    detail: untouched('detail') ? TAGS[tag].detail : d.detail,
    ...(hasNumbers(kind) ? {} : { km: '', min: '', hrMin: '', hrMax: '', upM: '' }),
  }
}

/** A template from the library, copied into the day: all of it, ready to be changed. */
export function withTemplate(
  d: SessionDraft,
  t: SessionTemplate,
  original: SessionDraft,
): SessionDraft {
  return {
    ...withTag(d, t.tag, original),
    title: t.title,
    detail: t.detail || TAGS[t.tag].detail,
    km: text(t.targetKm),
    min: text(t.targetMin),
    hrMin: text(t.hrMin),
    hrMax: text(t.hrMax),
    upM: text(t.upM),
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
  if (d.detail.trim().length > 1000) e.detail = 'Keep the note under 1000 characters.'
  const km = kmOf(d.km)
  if (d.km.trim() && (km === null || km <= 0 || km > 300)) {
    e.km = 'Enter km like 8 or 8.5, or leave it empty.'
  }
  const min = d.min.trim()
  if (min && (!/^\d{1,4}$/.test(min) || Number(min) < 1 || Number(min) > 1440)) {
    e.min = 'Enter whole minutes, like 45, or leave it empty.'
  }
  return hasNumbers(d.kind) ? { ...e, ...validateEffort(d) } : e
}

export function draftToSession(d: SessionDraft): SessionEdit {
  const session: SessionEdit = { kind: d.kind, title: d.title.trim(), detail: d.detail.trim() }
  const km = kmOf(d.km)
  if (hasNumbers(d.kind) && d.km.trim() && km !== null) session.targetKm = km
  if (hasNumbers(d.kind) && d.min.trim()) session.targetMin = Number(d.min.trim())
  if (d.kind === 'quality' && d.focus) session.focus = d.focus
  if (hasNumbers(d.kind)) Object.assign(session, effortOfDraft(d))
  return session
}

/** The day as a new template, to use again. Only a note the coach wrote goes along. */
export function templateOf(d: SessionDraft): TemplateEdit {
  const { title, detail, targetKm, targetMin, hrMin, hrMax, upM } = draftToSession(d)
  const numbers = Object.fromEntries(
    Object.entries({ targetKm, targetMin, hrMin, hrMax, upM }).filter(([, v]) => v !== undefined),
  )
  return { tag: draftTag(d), title, detail: ownNote(d) ? detail : '', ...numbers }
}
