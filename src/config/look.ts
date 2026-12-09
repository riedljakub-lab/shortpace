// Your look is one pixel runner from the design system. Nothing else is chosen.
import { DEFAULT_RUNNER, isRunnerId, runnerOf, type RunnerId } from './runners'

export interface Look {
  runner: RunnerId
}

export const DEFAULT_LOOK: Look = { runner: DEFAULT_RUNNER }

// Before pixel runners there were 5 classes, and gym split by body.
const FROM_CLASS: Record<string, RunnerId> = {
  'trail-runner': 'trail-runner',
  street: 'street',
  marathon: 'marathon',
  'old-shirt': 'old-shirt',
}
function fromClass(runnerClass: unknown, body: unknown): RunnerId | null {
  if (runnerClass === 'gym') return body === 'female' ? 'gym-girlie' : 'gym-bro'
  return FROM_CLASS[String(runnerClass)] ?? null
}

/** Only known runners survive: what someone stored never reaches the drawing unchecked. */
export function toLook(v: Record<string, unknown>): Look {
  if (isRunnerId(v.runner)) return { runner: v.runner }
  return { runner: fromClass(v.runnerClass, v.body) ?? DEFAULT_RUNNER }
}

export const runnerName = (look: Look): string => runnerOf(look.runner).name

// ---- profiles saved before V4 (browser data and backups) ----
const OLD_PERSONAS: Record<string, RunnerId> = {
  'couch-potato': 'couch-to-5k',
  'gym-girlie': 'gym-girlie',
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
