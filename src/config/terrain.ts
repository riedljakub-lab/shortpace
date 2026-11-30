/*
 * CATEGORY and CLIMBING. All numbers are PLACEHOLDER. TODO: review with the running coach.
 */
import type { QualityKind } from './planRules'

export const CATEGORIES = [
  { id: 'trail', name: 'Trail', tagline: 'Paths, hills and forest.' },
  { id: 'ultra-trail', name: 'Ultra-trail', tagline: 'Long days in the mountains.' },
  { id: 'universal', name: 'Universal', tagline: 'A bit of everything.' },
  { id: 'asphalt', name: 'Asphalt', tagline: 'Roads, flat and fast.' },
] as const
export type Category = (typeof CATEGORIES)[number]['id']
export const CATEGORY_IDS = CATEGORIES.map((c) => c.id)

/** Which quality session comes first. Universal and asphalt are the same for now. */
export const QUALITY_BY_CATEGORY: Record<Category, readonly QualityKind[]> = {
  trail: ['hills', 'tempo', 'intervals'],
  'ultra-trail': ['hills', 'tempo', 'intervals'],
  universal: ['tempo', 'intervals', 'hills'],
  asphalt: ['tempo', 'intervals', 'hills'],
}

/** Climbing this much costs about as much as one extra flat km. */
export const CLIMB_M_PER_FLAT_KM = 100

/** Asked when a file has no climbing. Metres up per km. */
export const TERRAINS = [
  { id: 'flat', name: 'Flat', climbPerKm: 0 },
  { id: 'rolling', name: 'Rolling', climbPerKm: 10 },
  { id: 'hilly', name: 'Hilly', climbPerKm: 25 },
  { id: 'mountain', name: 'Mountain', climbPerKm: 50 },
] as const
export type Terrain = (typeof TERRAINS)[number]['id']

/** The goal check looks at runs this recent. */
export const GOAL_CHECK_DAYS = 90
/**
 * Watches get climbing wrong. Faster than this share of your median flat-equivalent pace
 * means the climbing (or distance) is probably an error, so the run can't be the evidence.
 * Only once there are enough runs to tell.
 */
export const OUTLIER = { minRuns: 5, fasterThanShareOfMedian: 0.75 } as const

/** A suggested goal pace is rounded up to this many seconds. */
export const SUGGESTED_PACE_STEP = 5
