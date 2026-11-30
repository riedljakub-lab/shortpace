/*
 * INTENSITY 1–5 from heart rate. All numbers are PLACEHOLDER.
 * TODO: review names and limits with the running coach.
 */
export const INTENSITIES = [
  { level: 1, name: 'Recovery', fromPct: 0 },
  { level: 2, name: 'Endurance', fromPct: 60 },
  { level: 3, name: 'Tempo', fromPct: 70 },
  { level: 4, name: 'Threshold', fromPct: 80 },
  { level: 5, name: 'Extreme', fromPct: 90 },
] as const
export type Intensity = (typeof INTENSITIES)[number]['level']

export const HEART = {
  /** Estimated max = base − perYear × age. */
  base: 208,
  perYear: 0.7,
  /** A value this far above what's expected is a sensor error. */
  sensorErrorAbove: 20,
  /** A peak of at least this % of your max lifts the run one level. */
  peakLiftPct: 95,
} as const
/** From this level on, an imported run counts as Fast. */
export const FAST_FROM_INTENSITY = 4
/** Estimated effort of an imported easy run per level. Never 7+: that triggers rest advice. */
export const EASY_EFFORT: Record<Intensity, number> = { 1: 2, 2: 4, 3: 5, 4: 5, 5: 5 }
