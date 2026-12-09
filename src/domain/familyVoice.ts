// Which family a runner belongs to, and which of the family's lines to show. The pick comes
// from a seed (a run id, a level, a date), so the same moment always shows the same line.
import { FAMILY_LINES, type FamilyId, type Moment } from '../config/familyVoice'
import { runnerOf, type RunnerId } from '../config/runners'

export function familyOf(runner: RunnerId): FamilyId {
  return runnerOf(runner).family
}

/** A small, stable number from any text: the same seed always picks the same line. */
function pick(seed: string, count: number): number {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 1_000_003
  return h % count
}

export function familyLine(runner: RunnerId, moment: Moment, seed: string | number): string {
  const lines = FAMILY_LINES[familyOf(runner)][moment]
  return lines[pick(String(seed), lines.length)] ?? lines[0] ?? ''
}
