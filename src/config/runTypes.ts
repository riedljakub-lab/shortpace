// What a run is. Saved as a type (easy, long, fast, race) plus, for fast runs, a focus; shown
// everywhere as one of five labels. Race is only found in old runs and imports, and shows as Long.

export const RUN_TYPE_IDS = ['easy', 'long', 'fast', 'race'] as const
export type RunType = (typeof RUN_TYPE_IDS)[number]

/** What a fast run was. Optional; only fast runs (and the coach's hard sessions) have one. */
export const RUN_FOCUS_IDS = ['sprints', 'hills', 'intervals'] as const
export type RunFocus = (typeof RUN_FOCUS_IDS)[number]

export const SESSION_LABELS = [
  { id: 'zone2', name: 'Zone 2' },
  { id: 'long', name: 'Long' },
  { id: 'intervals', name: 'Intervals' },
  { id: 'hills', name: 'Hills' },
  { id: 'sprints', name: 'Sprints' },
] as const
export type LabelId = (typeof SESSION_LABELS)[number]['id']

/** A fast run with no focus counts as Intervals. */
export function labelOf(run: { type: RunType; focus?: RunFocus | '' }): LabelId {
  if (run.type === 'easy') return 'zone2'
  if (run.type === 'fast') return run.focus || 'intervals'
  return 'long'
}

/** The way back, for the pickers: what to save when a label is chosen. */
export function fromLabel(label: LabelId): { type: RunType; focus: RunFocus | '' } {
  if (label === 'zone2') return { type: 'easy', focus: '' }
  if (label === 'long') return { type: 'long', focus: '' }
  return { type: 'fast', focus: label }
}

export const labelName = (id: LabelId) => SESSION_LABELS.find((l) => l.id === id)?.name ?? id

export const runLabel = (run: { type: RunType; focus?: RunFocus | '' }) => labelName(labelOf(run))

/** Effort is kept 1–10 and asked 1–5 (saved as 2, 4, 6, 8, 10); old odd values round up: 7 → 4. */
export const effortOf5 = (stored: number) => Math.ceil(stored / 2)
