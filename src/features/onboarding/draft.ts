// Onboarding answers while the user is still filling them in, plus validation per step.
// Text inputs stay as strings here; they become numbers only in draftToProfile().
import type { ShortsStyleId } from '../../config/cosmetics'
import type { DistanceClassId } from '../../config/distances'
import { DEFAULT_LOOK, type Look } from '../../config/look'
import { PROFILE_LIMITS } from '../../config/profileRules'
import { sortWeekdays, todayIso, type Weekday } from '../../domain/dates'
import { formatPace, parseDuration, parseKm, parsePace } from '../../domain/pace'
import { birthYears } from '../../domain/ageCategory'
import { realityCheck } from '../../domain/realityCheck'
import type { Baseline, Profile } from '../../domain/types'

export const STEP_IDS = ['runner', 'goal', 'schedule', 'fitness', 'check', 'login'] as const
export type StepId = (typeof STEP_IDS)[number]

export type BaselineKind = Baseline['kind']

export interface OnboardingDraft {
  nickname: string
  look: Look
  shorts: ShortsStyleId
  distanceClass: DistanceClassId | null
  realName: string
  isCoach: boolean
  sex: 'men' | 'women' | null
  /** True once picked by hand; until then it follows the body. */
  sexPicked: boolean
  birthYear: number | null
  runDays: Weekday[]
  longRunDay: Weekday | null
  /** True once the user picks the long-run day themselves; until then we keep suggesting one. */
  longRunDayPicked: boolean
  longestRunKm: string
  canRun30Min: boolean | null
  ranRegularly3Months: boolean | null
  baselineKind: BaselineKind | null
  raceDistance: DistanceClassId
  raceTime: string
  easyPace: string
  goalPace: string
  email: string
  password: string
  adult: boolean
}

export type DraftErrors = Partial<Record<keyof OnboardingDraft, string>>

export const INITIAL_DRAFT: OnboardingDraft = {
  nickname: '',
  look: DEFAULT_LOOK,
  shorts: 'navy',
  distanceClass: null,
  realName: '',
  isCoach: false,
  sex: 'women', // DEFAULT_LOOK has a female body
  sexPicked: false,
  birthYear: null,
  runDays: [],
  longRunDay: null,
  longRunDayPicked: false,
  longestRunKm: '',
  canRun30Min: null,
  ranRegularly3Months: null,
  baselineKind: null,
  raceDistance: '5k',
  raceTime: '',
  easyPace: '',
  goalPace: '',
  email: '',
  password: '',
  adult: false,
}

const L = PROFILE_LIMITS
const PACE_RANGE = `between ${formatPace(L.fastestPaceSecPerKm)} and ${formatPace(L.slowestPaceSecPerKm)}`

function paceError(text: string, what: string): string | undefined {
  const pace = parsePace(text)
  if (pace === null) return `Enter ${what} as minutes:seconds, like 6:15.`
  if (pace < L.fastestPaceSecPerKm || pace > L.slowestPaceSecPerKm) {
    return `That looks like a typo. Enter a pace ${PACE_RANGE} per km.`
  }
  return undefined
}

/** Returns an error message per field that blocks the step. Empty object = good to go. */
export function validateStep(step: StepId, d: OnboardingDraft): DraftErrors {
  const e: DraftErrors = {}
  switch (step) {
    case 'runner': {
      const n = d.nickname.trim().length
      if (n < 2 || n > 24) e.nickname = 'Enter a nickname of 2 to 24 characters.'
      break
    }
    case 'schedule':
      if (d.birthYear === null || !birthYears(new Date().getFullYear()).includes(d.birthYear)) {
        e.birthYear = 'Choose your birth year.'
      }
      if (d.runDays.length < L.minRunDays) {
        e.runDays = `Pick at least ${L.minRunDays} days. One will be your long run.`
      }
      if (!d.longRunDay || !d.runDays.includes(d.longRunDay)) {
        e.longRunDay = 'Pick your long-run day from the days you chose.'
      }
      break
    case 'fitness': {
      const km = parseKm(d.longestRunKm)
      if (km === null || km > L.maxLongestRunKm) {
        e.longestRunKm = 'Enter a distance in km, like 5 or 7.5. Enter 0 if you haven’t run.'
      }
      if (d.canRun30Min === null) e.canRun30Min = 'Choose yes or no.'
      if (d.ranRegularly3Months === null) e.ranRegularly3Months = 'Choose yes or no.'
      if (!d.baselineKind) e.baselineKind = 'Choose one. "I don’t know" is fine.'
      if (d.baselineKind === 'race' && parseDuration(d.raceTime) === null) {
        e.raceTime = 'Enter the time as mm:ss or h:mm:ss, like 27:40 or 1:02:10.'
      }
      if (d.baselineKind === 'easyPace') {
        const err = paceError(d.easyPace, 'your easy pace')
        if (err) e.easyPace = err
      }
      break
    }
    case 'goal': {
      if (!d.distanceClass) e.distanceClass = 'Pick a distance to continue.'
      const err = paceError(d.goalPace, 'your goal pace')
      if (err) e.goalPace = err
      const n = d.realName.trim().length
      if (n < 2 || n > 80) e.realName = 'Enter your real name (2 to 80 characters).'
      if (!d.sex) e.sex = 'Choose one.'
      break
    }
    case 'check':
      // The reality check only informs. It never blocks.
      break
    case 'login':
      if (!/^\S+@\S+\.\S+$/.test(d.email.trim())) e.email = 'Enter your email address.'
      // Same rule as the server (supabase/config.jsonc).
      if (d.password.length < 10 || !/[a-z]/i.test(d.password) || !/\d/.test(d.password)) {
        e.password = 'Use at least 10 characters, with letters and numbers.'
      }
      if (!d.adult) e.adult = 'Accounts are for people who are 18 or older.'
      break
  }
  return e
}

/** True when every question passes (the login comes after them). */
export function isComplete(d: OnboardingDraft): boolean {
  return STEP_IDS.every(
    (step) => step === 'login' || Object.keys(validateStep(step, d)).length === 0,
  )
}

/** Turns a fully valid draft into the Profile we save. Throws if a step is still invalid. */
export function draftToProfile(d: OnboardingDraft, now: Date = new Date()): Profile {
  const km = parseKm(d.longestRunKm)
  const goal = parsePace(d.goalPace)
  if (
    !isComplete(d) ||
    !d.distanceClass ||
    !d.sex ||
    d.birthYear === null ||
    !d.longRunDay ||
    km === null ||
    d.canRun30Min === null ||
    d.ranRegularly3Months === null ||
    goal === null
  ) {
    throw new Error('Onboarding is not complete')
  }

  let baseline: Baseline = { kind: 'unknown' }
  if (d.baselineKind === 'race') {
    baseline = { kind: 'race', distance: d.raceDistance, timeSec: parseDuration(d.raceTime) ?? 0 }
  } else if (d.baselineKind === 'easyPace') {
    baseline = { kind: 'easyPace', secPerKm: parsePace(d.easyPace) ?? 0 }
  }

  return {
    look: d.look,
    distanceClass: d.distanceClass,
    classChosenOn: todayIso(now),
    sex: d.sex,
    age: now.getFullYear() - d.birthYear,
    runDays: sortWeekdays(d.runDays),
    longRunDay: d.longRunDay,
    longestRunKm30d: km,
    canRun30Min: d.canRun30Min,
    ranRegularly3Months: d.ranRegularly3Months,
    baseline,
    goalPaceSecPerKm: goal,
    createdAt: now.toISOString(),
  }
}

/** What the database's create_account function expects. No email or password in here. */
export function draftToAccount(d: OnboardingDraft, now: Date = new Date()) {
  const p = draftToProfile(d, now)
  const check = realityCheck(p)
  const goal_status = {
    'within-reach': 'realistic',
    beyond: 'over-ambitious',
    'no-baseline': 'unchecked',
  }
  return {
    nickname: d.nickname.trim(),
    real_name: d.realName.trim(),
    is_coach: d.isCoach,
    adult: d.adult,
    avatar: {
      body: d.look.body,
      class: d.look.runnerClass,
      skin: d.look.skin,
      hair: d.look.hair,
      hair_color: d.look.hairColor,
      facial_hair: d.look.facialHair,
      shirt_color: d.look.shirtColor,
      shorts_style: d.shorts,
      shoe_type: d.look.shoeType,
      shoe_color: d.look.shoeColor,
    },
    runner: {
      sex: p.sex,
      birth_year: d.birthYear,
      distance_class: p.distanceClass,
      category: 'universal', // asked in V5
      run_days: p.runDays,
      long_run_day: p.longRunDay,
      baseline: p.baseline,
      longest_run_km: p.longestRunKm30d,
      can_run_30_min: p.canRun30Min,
      ran_regularly_3_months: p.ranRegularly3Months,
      goal_pace_s: p.goalPaceSecPerKm,
      goal_status: goal_status[check.status],
    },
  }
}
