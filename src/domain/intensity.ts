import { HEART, INTENSITIES, type Intensity } from '../config/intensity'
import type { Run } from './types'

type Beats = Pick<Run, 'avgHeartRate' | 'maxHeartRate'>

/** The age formula, or your highest believable recorded peak when that is higher. */
export function personalMaxHr(age: number, runs: readonly Beats[]): number {
  const estimate = Math.round(HEART.base - HEART.perYear * age)
  const peaks = runs
    .map((r) => r.maxHeartRate ?? 0)
    .filter((peak) => peak <= estimate + HEART.sensorErrorAbove)
  return Math.max(estimate, ...peaks)
}

/** Null without an average: intensity is never guessed. */
export function intensityOf(run: Beats, maxHr: number): Intensity | null {
  const { avgHeartRate: avg, maxHeartRate: peak } = run
  if (avg === undefined || avg > maxHr + HEART.sensorErrorAbove) return null
  const level = INTENSITIES.filter((i) => avg * 100 >= i.fromPct * maxHr).length
  // A peak above your own max was judged a sensor error, so it doesn't count here either.
  const lifts =
    peak !== undefined && peak <= maxHr && peak * 100 >= HEART.peakLiftPct * maxHr ? 1 : 0
  return Math.min(5, level + lifts) as Intensity
}

export const intensityName = (level: Intensity): string => INTENSITIES[level - 1]?.name ?? ''
/** "3 Tempo" */
export const intensityLabel = (level: Intensity): string => `${level} ${intensityName(level)}`
