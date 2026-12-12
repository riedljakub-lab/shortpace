// What a run is. Saved as a type (easy, long, fast, race) plus, for fast runs, a focus; shown
// everywhere as one of six labels.

export const RUN_TYPE_IDS = ['easy', 'long', 'fast', 'race'] as const
export type RunType = (typeof RUN_TYPE_IDS)[number]

/** What a fast run was. Optional; only fast runs (and the coach's hard sessions) have one. */
export const RUN_FOCUS_IDS = ['sprints', 'hills', 'intervals'] as const
export type RunFocus = (typeof RUN_FOCUS_IDS)[number]
/** A planned hard session can also be a race; the run logged from it is then of type race. */
export const PLAN_FOCUS_IDS = [...RUN_FOCUS_IDS, 'race'] as const
export type PlanFocus = (typeof PLAN_FOCUS_IDS)[number]

export const SESSION_LABELS = [
  { id: 'zone2', name: 'Zone 2' },
  { id: 'long', name: 'Long' },
  { id: 'intervals', name: 'Intervals' },
  { id: 'hills', name: 'Hills' },
  { id: 'sprints', name: 'Sprints' },
  { id: 'race', name: 'Race' },
] as const
export type LabelId = (typeof SESSION_LABELS)[number]['id']

/** A fast run with no focus counts as Intervals. */
export function labelOf(run: { type: RunType; focus?: RunFocus | '' }): LabelId {
  if (run.type === 'easy') return 'zone2'
  if (run.type === 'fast') return run.focus || 'intervals'
  return run.type
}

/** The way back, for the pickers: what to save when a label is chosen. */
export function fromLabel(label: LabelId): { type: RunType; focus: RunFocus | '' } {
  if (label === 'zone2') return { type: 'easy', focus: '' }
  if (label === 'long' || label === 'race') return { type: label, focus: '' }
  return { type: 'fast', focus: label }
}

/**
 * The sessions picked in the address (`?session=zone2,race`), in the usual order. Empty means all
 * of them, and so does picking every one.
 */
export function parseLabels(value: string | null): LabelId[] {
  const asked = value?.split(',') ?? []
  const picked = SESSION_LABELS.filter((l) => asked.includes(l.id)).map((l) => l.id)
  return picked.length === SESSION_LABELS.length ? [] : picked
}

export const labelName = (id: LabelId) => SESSION_LABELS.find((l) => l.id === id)?.name ?? id

export const runLabel = (run: { type: RunType; focus?: RunFocus | '' }) => labelName(labelOf(run))

/** The effort (of 5) a label usually feels like: filled in when you pick it, yours to change. */
export const LABEL_EFFORT: Record<LabelId, number> = {
  zone2: 1,
  long: 2,
  intervals: 3,
  hills: 3,
  sprints: 4,
  race: 5,
}

/** Effort is kept 1–10 and asked 1–5 (saved as 2, 4, 6, 8, 10); old odd values round up: 7 → 4. */
export const effortOf5 = (stored: number) => Math.ceil(stored / 2)
