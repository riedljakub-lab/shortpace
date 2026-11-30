import { PROFILE_LIMITS } from '../config/profileRules'

/**
 * Race-style category by the lower age: M18 (18–34), M35, M40... Same for W.
 * The database sets the stored one with the same rule (private.set_age_category).
 */
export function ageCategory(sex: 'men' | 'women', birthYear: number, year: number): string {
  const age = year - birthYear
  const lower = age < 35 ? 18 : Math.min(age - (age % 5), 90)
  return `${sex === 'women' ? 'W' : 'M'}${lower}`
}

/** Newest first: 18 to the oldest allowed. */
export function birthYears(year: number): number[] {
  const { adultAge, maxAge } = PROFILE_LIMITS
  return Array.from({ length: maxAge - adultAge + 1 }, (_, i) => year - adultAge - i)
}
