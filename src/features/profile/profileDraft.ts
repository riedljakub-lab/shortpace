import type { Look } from '../../config/look'
import { PROFILE_LIMITS } from '../../config/profileRules'
import type { Category } from '../../config/terrain'
import { birthYears } from '../../domain/ageCategory'
import { sortWeekdays, type Weekday } from '../../domain/dates'
import { GOAL_STATUS, profileGoalCheck } from '../../domain/goalCheck'
import { suggestLongRunDay } from '../../domain/longRunDay'
import { formatPace, parsePace } from '../../domain/pace'
import type { Profile, Run } from '../../domain/types'
import { paceError } from '../onboarding/draft'

export interface ProfileDraft {
  nickname: string
  realName: string
  isCoach: boolean
  sex: 'women' | 'men' | null
  look: Look
  birthYear: number
  category: Category
  runDays: Weekday[]
  goalPace: string
}
export type ProfileErrors = Partial<Record<keyof ProfileDraft, string>>

export interface AccountNames {
  nickname: string
  realName: string
  isCoach: boolean
}

export function draftFrom(p: Profile, account: AccountNames | null): ProfileDraft {
  return {
    nickname: account?.nickname ?? '',
    realName: account?.realName ?? '',
    isCoach: account?.isCoach ?? false,
    sex: p.sex === 'unspecified' ? null : p.sex,
    look: p.look,
    birthYear: Number(p.createdAt.slice(0, 4)) - p.age,
    category: p.category,
    runDays: p.runDays,
    goalPace: formatPace(p.goalPaceSecPerKm),
  }
}

export function validateProfile(d: ProfileDraft, withAccount: boolean): ProfileErrors {
  const e: ProfileErrors = {}
  const nick = d.nickname.trim().length
  const name = d.realName.trim().length
  if (withAccount && (nick < 2 || nick > 24)) e.nickname = 'Enter a nickname of 2 to 24 characters.'
  if (withAccount && (name < 2 || name > 80)) {
    e.realName = 'Enter your real name (2 to 80 characters).'
  }
  if (!d.sex) e.sex = 'Choose your race category.'
  if (!birthYears(new Date().getFullYear()).includes(d.birthYear)) {
    e.birthYear = 'Choose your birth year.'
  }
  if (d.runDays.length < PROFILE_LIMITS.minRunDays) {
    e.runDays = `Pick at least ${PROFILE_LIMITS.minRunDays} days. One will be your long run.`
  }
  const pace = paceError(d.goalPace, 'your goal pace')
  if (pace) e.goalPace = pace
  return e
}

/** The changed profile, or null while the form isn't valid yet. */
export function applyDraft(p: Profile, d: ProfileDraft): Profile | null {
  const goal = parsePace(d.goalPace)
  if (!d.sex || goal === null) return null
  // Same run days keep their long-run day: an unrelated edit must not move it.
  const sameDays = sortWeekdays(d.runDays).join() === sortWeekdays(p.runDays).join()
  return {
    ...p,
    sex: d.sex,
    look: { ...d.look, body: d.sex === 'women' ? 'female' : 'male' },
    age: Number(p.createdAt.slice(0, 4)) - d.birthYear,
    category: d.category,
    runDays: sortWeekdays(d.runDays),
    longRunDay: sameDays ? p.longRunDay : (suggestLongRunDay(d.runDays) ?? p.longRunDay),
    goalPaceSecPerKm: goal,
  }
}

/** What the database's update_my_profile function expects. */
export function draftToUpdate(next: Profile, d: ProfileDraft, runs: readonly Run[], today: string) {
  return {
    nickname: d.nickname.trim(),
    real_name: d.realName.trim(),
    is_coach: d.isCoach,
    avatar: {
      class: next.look.runnerClass,
      skin: next.look.skin,
      hair: next.look.hair,
      hair_color: next.look.hairColor,
      facial_hair: next.look.facialHair,
      shirt_color: next.look.shirtColor,
      shoe_type: next.look.shoeType,
      shoe_color: next.look.shoeColor,
    },
    runner: {
      sex: next.sex,
      birth_year: d.birthYear,
      category: next.category,
      run_days: next.runDays,
      long_run_day: next.longRunDay,
      goal_pace_s: next.goalPaceSecPerKm,
      goal_status: GOAL_STATUS[profileGoalCheck(next, runs, today).status],
    },
  }
}
