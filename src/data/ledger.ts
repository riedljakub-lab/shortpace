// Turns stored rows (ledger entries, plan sessions) into what the screens already understand.
import { HEAT_WEEKS } from '../domain/heatmap'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isRunnerId } from '../config/runners'
import type { DistanceClassId } from '../config/distances'
import { PLAN_RULES } from '../config/planRules'
import { PLAN_FOCUS_IDS } from '../config/runTypes'
import { addDays, mondayOf, WEEKDAY_IDS } from '../domain/dates'
import type { EarningEvent } from '../domain/economy'
import { longestRecentKm } from '../domain/history'
import {
  baseWeeksFor,
  generateWeekPlan,
  planWeekNumber,
  type DayPlan,
  type PlannedSession,
  type SessionKind,
  type WeekPlan,
} from '../domain/plan'
import type { Profile, Run } from '../domain/types'
import type { Purchase, Wallet } from '../domain/wallet'

type Row = Record<string, unknown>
const EARNED = new Set(['run', 'rest-day', 'week-complete', 'onboarding'])

export function rowsToEvents(rows: readonly Row[]): EarningEvent[] {
  return rows
    .filter((r) => EARNED.has(String(r.kind)))
    .map((r) => ({
      date: String(r.earned_on),
      kind: r.kind as EarningEvent['kind'],
      xp: Number(r.xp),
      coins: Number(r.coins),
      // A getting-started reward says which step it paid: 'onboarding:coach'.
      label: String(r.kind === 'onboarding' ? r.source_key : r.kind),
    }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** Purchases only. Shorts bought earlier and their payback cancel out, so both are left out. */
export function rowsToWallet(rows: readonly Row[]): Wallet {
  const purchases = rows.flatMap((r): Purchase[] => {
    const base = { id: String(r.id), date: String(r.earned_on), cost: -Number(r.coins) }
    if (r.kind === 'runner' && isRunnerId(r.item))
      return [{ ...base, kind: 'runner', itemId: r.item }]
    if (r.kind !== 'class-switch') return []
    const [from, to] = String(r.item).split('>') as [DistanceClassId, DistanceClassId]
    return [{ ...base, kind: 'class-switch', from, to }]
  })
  return { purchases }
}

/** Weeks from the start until this week that were never saved (you were away, or it's a new week). */
export function missingWeeks(
  profile: Profile,
  runs: readonly Run[],
  saved: ReadonlySet<string>,
  today: string,
): WeekPlan[] {
  const weeks: WeekPlan[] = []
  for (let m = mondayOf(profile.classChosenOn); m <= today; m = addDays(m, 7)) {
    if (saved.has(m)) continue
    // Only runs from before that week: a plan never knows the future.
    const longest = longestRecentKm({ profile, runs, onDate: m })
    weeks.push(generateWeekPlan({ profile, weekOf: m, longestRecentKm: longest }))
  }
  return weeks
}

/** The oldest week the screens look back to: the heatmap's first column. */
export const historyFrom = (today: string) => addDays(mondayOf(today), (1 - HEAT_WEEKS) * 7)

export function weekToRow(week: WeekPlan): Row {
  return {
    week_start: week.startDate,
    sessions: week.days.map(({ date, session: s }) => ({
      date,
      kind: s.kind,
      title: s.title,
      detail: s.detail,
      target_km: s.targetKm ?? null,
      target_min: s.targetMin ?? null,
      focus: s.focus ?? null,
    })),
  }
}

export function rowsToWeek(monday: string, rows: readonly Row[], profile: Profile): WeekPlan {
  const weekNumber = planWeekNumber(profile.classChosenOn, monday)
  const days: DayPlan[] = WEEKDAY_IDS.map((day, i) => {
    const date = addDays(monday, i)
    const row = rows.find((r) => r.date === date)
    if (!row) {
      const free: PlannedSession = { kind: 'rest', title: 'Free day', detail: '', hard: false }
      return { day, date, session: free, free: true }
    }
    const kind = row.kind as SessionKind
    const session: PlannedSession = {
      kind,
      title: String(row.title),
      detail: String(row.detail),
      hard: (PLAN_RULES.hardSessions as readonly string[]).includes(kind),
    }
    if (row.target_km !== null) session.targetKm = Number(row.target_km)
    if (row.target_min !== null) session.targetMin = Number(row.target_min)
    // `!= null`: also absent in rows from before these columns.
    if (row.target_hr_min != null) session.hrMin = Number(row.target_hr_min)
    if (row.target_hr_max != null) session.hrMax = Number(row.target_hr_max)
    if (row.target_up_m != null) session.upM = Number(row.target_up_m)
    const focus = PLAN_FOCUS_IDS.find((id) => id === row.focus)
    if (kind === 'quality' && focus) session.focus = focus
    return row.edited_by ? { day, date, session, editedByCoach: true } : { day, date, session }
  })
  const phase = weekNumber <= baseWeeksFor(profile) ? 'base' : 'build'
  return { weekNumber, phase, startDate: monday, days }
}

/** Stored weeks from `monday` on, as the database has them, with their sessions. */
export async function readWeekRows(
  db: SupabaseClient,
  accountId: string,
  monday: string,
): Promise<Row[]> {
  const { data, error } = await db
    .from('plan_week')
    .select('id, week_start, plan_session(*)')
    .eq('account_id', accountId)
    .gte('week_start', monday)
    .order('week_start')
  if (error) throw new Error(error.message)
  return data as Row[]
}

export const rowsToWeeks = (rows: readonly Row[], profile: Profile): WeekPlan[] =>
  rows.map((w) => ({
    ...rowsToWeek(String(w.week_start), (w.plan_session ?? []) as Row[], profile),
    id: String(w.id),
  }))

export async function loadWeeks(
  db: SupabaseClient,
  accountId: string,
  monday: string,
  profile: Profile,
): Promise<WeekPlan[]> {
  return rowsToWeeks(await readWeekRows(db, accountId, monday), profile)
}

/** The saved week when there is one; a preview otherwise (not stored yet, or logged out). */
export function weekPlanFor(
  saved: readonly WeekPlan[],
  input: Parameters<typeof generateWeekPlan>[0],
): WeekPlan {
  return saved.find((w) => w.startDate === mondayOf(input.weekOf)) ?? generateWeekPlan(input)
}
