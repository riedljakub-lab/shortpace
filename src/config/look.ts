// Everything the avatar editor offers. Ids are stored, so never rename one.
// Our own simple art style. The look says nothing about race category or training.

export const BODIES = [
  { id: 'female', name: 'Female' },
  { id: 'male', name: 'Male' },
] as const

/** Classes are for fun and looks only: they never change a plan. */
export const RUNNER_CLASSES = [
  {
    id: 'trail-runner',
    name: { male: 'Trail runner', female: 'Trail runner' },
    tagline: 'Cap, vest, mud. Lost on purpose.',
    type: 'trail-goat',
  },
  {
    id: 'street',
    name: { male: 'Street runner', female: 'Street runner' },
    tagline: 'Headphones on, city lights, no plan B.',
    type: 'weekend-warrior',
  },
  {
    id: 'gym',
    name: { male: 'Gymbro', female: 'Gym girlie' },
    tagline: 'Lifts first, runs second.',
    type: 'sprinter',
  },
  {
    id: 'marathon',
    name: { male: 'Marathon runner', female: 'Marathon runner' },
    tagline: 'Race bib on since breakfast.',
    type: 'diesel',
  },
  {
    id: 'old-shirt',
    name: { male: 'Old shirt guy', female: 'Old shirt girlie' },
    tagline: 'That shirt has seen things.',
    type: 'comeback-kid',
  },
] as const

export const SKINS = [
  { id: 'fair', name: 'Fair', color: '#ffdbac' },
  { id: 'light', name: 'Light', color: '#f1c27d' },
  { id: 'tan', name: 'Tan', color: '#e0ac69' },
  { id: 'brown', name: 'Brown', color: '#c68642' },
  { id: 'deep', name: 'Deep brown', color: '#8d5524' },
  { id: 'dark', name: 'Dark brown', color: '#5c3a21' },
] as const

export const HAIRS = [
  { id: 'short', name: 'Short' },
  { id: 'buzz', name: 'Buzz cut' },
  { id: 'curly', name: 'Curly' },
  { id: 'long', name: 'Long' },
  { id: 'ponytail', name: 'Ponytail' },
  { id: 'bun', name: 'Bun' },
  { id: 'bald', name: 'Bald' },
] as const

export const HAIR_COLORS = [
  { id: 'black', name: 'Black', color: '#1b1b1b' },
  { id: 'brown', name: 'Brown', color: '#4a2c17' },
  { id: 'auburn', name: 'Auburn', color: '#a0522d' },
  { id: 'blond', name: 'Blond', color: '#d9b44a' },
  { id: 'grey', name: 'Grey', color: '#9aa0a6' },
] as const

export const FACIAL_HAIRS = [
  { id: 'none', name: 'None' },
  { id: 'stubble', name: 'Stubble' },
  { id: 'moustache', name: 'Moustache' },
  { id: 'beard', name: 'Beard' },
] as const

export const SHIRT_COLORS = [
  { id: 'orange', name: 'Orange', color: '#e4572e' },
  { id: 'teal', name: 'Teal', color: '#2a9d8f' },
  { id: 'yellow', name: 'Yellow', color: '#f4b400' },
  { id: 'violet', name: 'Violet', color: '#6c5ce7' },
  { id: 'pink', name: 'Pink', color: '#e84393' },
  { id: 'blue', name: 'Blue', color: '#1e88e5' },
  { id: 'white', name: 'White', color: '#f8fafc' },
] as const

export const SHOE_TYPES = [
  { id: 'street', name: 'Street' },
  { id: 'all-terrain', name: 'All-terrain' },
  { id: 'hill', name: 'Hill' },
] as const

export const SHOE_COLORS = [
  { id: 'white', name: 'White', color: '#f8fafc' },
  { id: 'black', name: 'Black', color: '#333333' },
  { id: 'red', name: 'Red', color: '#d7263d' },
  { id: 'blue', name: 'Blue', color: '#1e88e5' },
  { id: 'lime', name: 'Lime', color: '#b8e017' },
] as const

type Id<T extends readonly { id: string }[]> = T[number]['id']
export type RunnerClass = Id<typeof RUNNER_CLASSES>

export interface Look {
  body: Id<typeof BODIES>
  runnerClass: RunnerClass
  skin: Id<typeof SKINS>
  hair: Id<typeof HAIRS>
  hairColor: Id<typeof HAIR_COLORS>
  facialHair: Id<typeof FACIAL_HAIRS>
  shirtColor: Id<typeof SHIRT_COLORS>
  shoeType: Id<typeof SHOE_TYPES>
  shoeColor: Id<typeof SHOE_COLORS>
}

export const DEFAULT_LOOK: Look = {
  body: 'female',
  runnerClass: 'trail-runner',
  skin: 'tan',
  hair: 'ponytail',
  hairColor: 'brown',
  facialHair: 'none',
  shirtColor: 'orange',
  shoeType: 'street',
  shoeColor: 'white',
}

const pick = <T extends string>(list: readonly { id: T }[], v: unknown, fallback: T): T =>
  list.find((o) => o.id === v)?.id ?? fallback

/** Only known ids survive: what someone stored never reaches the drawing unchecked. */
export function toLook(v: Record<string, unknown>): Look {
  const d = DEFAULT_LOOK
  return {
    body: pick(BODIES, v.body, d.body),
    runnerClass: pick(RUNNER_CLASSES, v.runnerClass, d.runnerClass),
    skin: pick(SKINS, v.skin, d.skin),
    hair: pick(HAIRS, v.hair, d.hair),
    hairColor: pick(HAIR_COLORS, v.hairColor, d.hairColor),
    facialHair: pick(FACIAL_HAIRS, v.facialHair, d.facialHair),
    shirtColor: pick(SHIRT_COLORS, v.shirtColor, d.shirtColor),
    shoeType: pick(SHOE_TYPES, v.shoeType, d.shoeType),
    shoeColor: pick(SHOE_COLORS, v.shoeColor, d.shoeColor),
  }
}

export function runnerClassOf(look: Look) {
  return RUNNER_CLASSES.find((c) => c.id === look.runnerClass) ?? RUNNER_CLASSES[0]
}
export const runnerClassName = (look: Look): string => runnerClassOf(look).name[look.body]

export const colorOf = (list: readonly { id: string; color: string }[], id: string): string =>
  list.find((o) => o.id === id)?.color ?? '#888888'

const nameOf = (list: readonly { id: string; name: string }[], id: string) =>
  (list.find((o) => o.id === id)?.name ?? '').toLowerCase()

/** Read out by screen readers. */
export function describeLook(l: Look): string {
  const hair =
    l.hair === 'bald'
      ? 'bald head'
      : `${nameOf(HAIR_COLORS, l.hairColor)} ${nameOf(HAIRS, l.hair)} hair`
  const face = l.facialHair === 'none' ? '' : `, ${nameOf(FACIAL_HAIRS, l.facialHair)}`
  return `${runnerClassName(l)} with ${hair}${face}, ${nameOf(SKINS, l.skin)} skin, ${nameOf(SHIRT_COLORS, l.shirtColor)} shirt, ${nameOf(SHOE_COLORS, l.shoeColor)} ${nameOf(SHOE_TYPES, l.shoeType)} shoes`
}

// ---- profiles saved before V4 (browser data and backups) ----
const OLD_LOOKS: Record<string, Partial<Look>> = {
  'look-1': { body: 'male', skin: 'deep', hair: 'curly', hairColor: 'black', shirtColor: 'orange' },
  'look-2': {
    body: 'female',
    skin: 'light',
    hair: 'ponytail',
    hairColor: 'auburn',
    shirtColor: 'teal',
  },
  'look-3': { body: 'male', skin: 'brown', hair: 'buzz', hairColor: 'brown', shirtColor: 'yellow' },
  'look-4': { body: 'male', skin: 'fair', hair: 'short', hairColor: 'blond', shirtColor: 'violet' },
  'look-5': { body: 'female', skin: 'dark', hair: 'bun', hairColor: 'black', shirtColor: 'pink' },
  'look-6': { body: 'female', skin: 'tan', hair: 'long', hairColor: 'brown', shirtColor: 'blue' },
}
const OLD_PERSONAS: Record<string, RunnerClass> = {
  'couch-potato': 'old-shirt',
  'gym-girlie': 'gym',
  'cloud-shoe-bro': 'street',
  'trail-goat': 'trail-runner',
  'track-rat': 'marathon',
  'weekend-warrior': 'old-shirt',
}

/** null when it isn't a look we ever saved. */
export function lookFromOld(avatarId: unknown, persona: unknown): Look | null {
  const look = OLD_LOOKS[String(avatarId)]
  const runnerClass = OLD_PERSONAS[String(persona)]
  return look && runnerClass ? { ...DEFAULT_LOOK, ...look, runnerClass } : null
}
