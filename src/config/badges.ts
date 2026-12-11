/*
 * BADGES. One-time achievements. PLACEHOLDER numbers; TODO: confirm with a running coach.
 * They bring no XP or coins, so nobody trains for pay. Only runs of at least 1 km since your
 * start count (like XP), and a run that was a big jump never unlocks a distance badge.
 * Ids are stored: never rename one. New ones also go into private.badge_kind (database).
 */
export type BadgeRule =
  | { kind: 'runs'; count: number }
  | { kind: 'longest'; km: number }
  | { kind: 'total-km'; km: number }
  | { kind: 'climb'; m: number }
  | { kind: 'weeks'; count: number }
  | { kind: 'streak'; weeks: number }
  | { kind: 'rest-days'; count: number }
  | { kind: 'easy-runs'; count: number; maxEffort: number }

export const BADGES = [
  {
    id: 'first-run',
    name: 'First steps',
    about: 'Your first run of 1 km or more.',
    rule: { kind: 'runs', count: 1 },
  },
  { id: 'run-5k', name: '5 km', about: 'A run of 5 km.', rule: { kind: 'longest', km: 5 } },
  { id: 'run-10k', name: '10 km', about: 'A run of 10 km.', rule: { kind: 'longest', km: 10 } },
  {
    id: 'run-half',
    name: 'Half marathon',
    about: 'A run of 21.1 km.',
    rule: { kind: 'longest', km: 21.1 },
  },
  {
    id: 'total-100',
    name: '100 km',
    about: '100 km in total.',
    rule: { kind: 'total-km', km: 100 },
  },
  {
    id: 'total-500',
    name: '500 km',
    about: '500 km in total.',
    rule: { kind: 'total-km', km: 500 },
  },
  {
    id: 'climb-1000',
    name: '1000 m up',
    about: '1000 metres climbed in total.',
    rule: { kind: 'climb', m: 1000 },
  },
  {
    id: 'week-1',
    name: 'Full week',
    about: 'Your first complete week.',
    rule: { kind: 'weeks', count: 1 },
  },
  {
    id: 'streak-4',
    name: 'A month in a row',
    about: '4 complete weeks in a row.',
    rule: { kind: 'streak', weeks: 4 },
  },
  {
    id: 'streak-12',
    name: 'A season in a row',
    about: '12 complete weeks in a row.',
    rule: { kind: 'streak', weeks: 12 },
  },
  {
    id: 'rest-10',
    name: 'Rest is training',
    about: '10 planned rest days taken.',
    rule: { kind: 'rest-days', count: 10 },
  },
  {
    id: 'easy-10',
    name: 'Truly easy',
    about: '10 Zone 2 runs at effort 2 of 5 or lower.',
    rule: { kind: 'easy-runs', count: 10, maxEffort: 4 },
  },
] as const satisfies readonly { id: string; name: string; about: string; rule: BadgeRule }[]

export type BadgeId = (typeof BADGES)[number]['id']
export const BADGE_IDS: readonly string[] = BADGES.map((b) => b.id)
