// Onboarding answers while the user is still filling them in, plus validation per step.
// Text inputs stay as strings here; they become numbers only in draftToProfile().
import type { ShortsStyleId } from '../../config/cosmetics'
import type { DistanceClassId } from '../../config/distances'
import { DEFAULT_LOOK, type Look } from '../../config/look'
import { PROFILE_LIMITS } from '../../config/profileRules'
import { sortWeekdays, todayIso, type Weekday } from '../../domain/dates'
import { formatPace, parseDuration, parseKm, parsePace } from '../../domain/pace'
import { birthYears } from '../../domain/ageCategory'
import type { Category, Terrain } from '../../config/terrain'
import { runToRow } from '../../data/accountSource'
import { addDays } from '../../domain/dates'
import { goalCheck, needsTerrain, type GoalCheck } from '../../domain/goalCheck'
import { suggestLongRunDay } from '../../domain/longRunDay'
import { classifyImported } from '../../import/classify'
import { fitnessFromRuns } from '../../domain/novice'
import { realityCheck } from '../../domain/realityCheck'
import type { Baseline, Profile, Run } from '../../domain/types'

export const STEP_IDS = ['runner', 'goal', 'schedule', 'data', 'fitness', 'check', 'login'] as const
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
  birthYear: number | null
  category: Category | null
  hasData: boolean | null
  /** Runs from the uploaded file. */
  runs: Run[]
  /** How hilly the runs without climbing usually are. */
  terrain: Terrain | null
  runDays: Weekday[]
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
  sex: null, // asked in step 1; also sets the avatar's body
  birthYear: null,
  category: null,
  hasData: null,
  runs: [],
  terrain: null,
  runDays: [],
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
      if (!d.sex) e.sex = 'Choose your race category.'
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
      break
    case 'data':
      if (!d.category) e.category = 'Choose what you run.'
      if (d.hasData === null) e.hasData = 'Choose yes or no.'
      if (d.hasData && !d.runs.length) {
        e.runs = 'Choose your file and press “Yes, use…”, or answer No above.'
      }
      if (d.hasData && d.category && !d.terrain && needsTerrain(d.category, d.runs, todayIso())) {
        e.terrain = 'Choose the closest one.'
      }
      break
    case 'fitness': {
      if (d.hasData) break // the runs answer these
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

export const draftAge = (d: OnboardingDraft, now: Date = new Date()): number | null =>
  d.birthYear === null ? null : now.getFullYear() - d.birthYear

/** The file's runs, judged with the age as it is now (it can change after the upload). */
export const draftRuns = (d: OnboardingDraft, now: Date = new Date()): Run[] =>
  classifyImported(d.runs, draftAge(d, now))

/** Steps this person sees. */
export function stepsFor(d: OnboardingDraft, online: boolean): StepId[] {
  return STEP_IDS.filter((id) => (id !== 'login' || online) && (id !== 'fitness' || !d.hasData))
}

/** Compares the goal with the uploaded runs, or with the answers when there are none. */
export function draftGoalCheck(d: OnboardingDraft, now: Date = new Date()): GoalCheck {
  const p = draftToProfile(d, now)
  return d.hasData
    ? goalCheck({ ...p, runs: draftRuns(d, now), terrain: d.terrain, today: todayIso(now) })
    : { check: realityCheck(p), evidence: null, goalClimbM: 0 }
}

/** Turns a fully valid draft into the Profile we save. Throws if a step is still invalid. */
export function draftToProfile(d: OnboardingDraft, now: Date = new Date()): Profile {
  const today = todayIso(now)
  const longRunDay = suggestLongRunDay(d.runDays)
  const recent = d.runs.filter((r) => r.date >= addDays(today, -30) && r.date <= today)
  const fitness = d.hasData
    ? fitnessFromRuns(d.runs, today)
    : { canRun30Min: d.canRun30Min, ranRegularly3Months: d.ranRegularly3Months }
  const km = d.hasData ? Math.max(0, ...recent.map((r) => r.distanceKm)) : parseKm(d.longestRunKm)
  const goal = parsePace(d.goalPace)
  if (
    !isComplete(d) ||
    !d.distanceClass ||
    !d.category ||
    !d.sex ||
    d.birthYear === null ||
    !longRunDay ||
    km === null ||
    fitness.canRun30Min === null ||
    fitness.ranRegularly3Months === null ||
    goal === null
  ) {
    throw new Error('Onboarding is not complete')
  }

  let baseline: Baseline = { kind: 'unknown' }
  if (d.hasData) {
    // unknown: the runs say it better
  } else if (d.baselineKind === 'race') {
    baseline = { kind: 'race', distance: d.raceDistance, timeSec: parseDuration(d.raceTime) ?? 0 }
  } else if (d.baselineKind === 'easyPace') {
    baseline = { kind: 'easyPace', secPerKm: parsePace(d.easyPace) ?? 0 }
  }

  return {
    look: d.look,
    distanceClass: d.distanceClass,
    category: d.category,
    classChosenOn: today,
    sex: d.sex,
    age: now.getFullYear() - d.birthYear,
    runDays: sortWeekdays(d.runDays),
    longRunDay,
    longestRunKm30d: km,
    canRun30Min: fitness.canRun30Min,
    ranRegularly3Months: fitness.ranRegularly3Months,
    baseline,
    goalPaceSecPerKm: goal,
    createdAt: now.toISOString(),
  }
}

/** What the database's create_account function expects. No email or password in here. */
export function draftToAccount(d: OnboardingDraft, now: Date = new Date()) {
  const p = draftToProfile(d, now)
  const { check, goalClimbM } = draftGoalCheck(d, now)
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
      category: p.category,
      run_days: p.runDays,
      long_run_day: p.longRunDay,
      baseline: p.baseline,
      longest_run_km: p.longestRunKm30d,
      // null = keep working it out from the runs
      can_run_30_min: d.hasData ? null : p.canRun30Min,
      ran_regularly_3_months: d.hasData ? null : p.ranRegularly3Months,
      goal_pace_s: p.goalPaceSecPerKm,
      goal_elevation_m: d.hasData ? goalClimbM : null,
      goal_status: goal_status[check.status],
    },
    runs: d.hasData ? draftRuns(d, now).map(runToRow) : [],
  }
}
