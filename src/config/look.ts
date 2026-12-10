// Your look is one pixel runner from the design system. Nothing else is chosen.
import { DEFAULT_RUNNER, isRunnerId, runnerLook, type RunnerId } from './runners'

export interface Look {
  runner: RunnerId
}

export const DEFAULT_LOOK: Look = { runner: DEFAULT_RUNNER }

// Before pixel runners there were 5 classes. Gym is one runner now; the profile's sex picks the variant.
const FROM_CLASS: Record<string, RunnerId> = {
  'trail-runner': 'trail-runner',
  street: 'street',
  marathon: 'marathon',
  'old-shirt': 'old-shirt',
}
function fromClass(runnerClass: unknown): RunnerId | null {
  if (runnerClass === 'gym') return 'gym-bro'
  return FROM_CLASS[String(runnerClass)] ?? null
}

/** Only known runners survive: what someone stored never reaches the drawing unchecked. */
export function toLook(v: Record<string, unknown>): Look {
  if (isRunnerId(v.runner)) return { runner: v.runner }
  // Gym girlie is the women's variant of the gym runner now; the profile's sex picks it.
  if (v.runner === 'gym-girlie') return { runner: 'gym-bro' }
  return { runner: fromClass(v.runnerClass) ?? DEFAULT_RUNNER }
}

export const runnerName = (look: Look, sex?: unknown): string => runnerLook(look.runner, sex).name

// ---- profiles saved before V4 (browser data and backups) ----
const OLD_PERSONAS: Record<string, RunnerId> = {
  'couch-potato': 'couch-to-5k',
  'gym-girlie': 'gym-bro',
  'cloud-shoe-bro': 'street',
  'trail-goat': 'trail-runner',
  'track-rat': 'sprinter',
  'weekend-warrior': 'old-shirt',
}
const OLD_LOOKS = new Set(['look-1', 'look-2', 'look-3', 'look-4', 'look-5', 'look-6'])

/** null when it isn't a look we ever saved. */
export function lookFromOld(avatarId: unknown, persona: unknown): Look | null {
  const runner = OLD_PERSONAS[String(persona)]
  return OLD_LOOKS.has(String(avatarId)) && runner ? { runner } : null
}
