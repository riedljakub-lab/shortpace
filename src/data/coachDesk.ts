import type { SupabaseClient } from '@supabase/supabase-js'
import { toLook, type Look } from '../config/look'
import { COACH_DASHBOARD } from '../config/coachDashboard'
import { addDays, mondayOf, todayIso } from '../domain/dates'
import type { OverviewInput } from '../domain/coachOverview'
import type { PlannedSession, WeekPlan } from '../domain/plan'
import type { Profile, Run, Sex } from '../domain/types'
import { lookFromRow, readAll, readPages, rowsToProfile, rowToRun } from './rows'
import { loadWeeks, rowsToWeek, weekToRow } from './ledger'

type Row = Record<string, unknown>

export interface Trainee {
  id: string
  nickname: string
  realName: string
  look: Look
  /** Picks the women's or men's runner. Missing when their profile can't be read. */
  sex?: Sex
}

export interface TraineePlan {
  trainee: Trainee
  profile: Profile
  runs: Run[]
  /** Stored weeks from this one on. */
  weeks: WeekPlan[]
}

export interface RunnerData extends OverviewInput {
  trainee: Trainee
}

export type SessionEdit = Pick<
  PlannedSession,
  'kind' | 'title' | 'detail' | 'targetKm' | 'targetMin' | 'focus'
>

/** Everything a coach can do. The database checks every call; this only asks. */
export interface CoachDesk {
  /** Throws when the server can't be reached. */
  trainees(): Promise<Trainee[]>
  /** Everything the dashboard needs, for all trainees at once. Throws like trainees(). */
  overview(): Promise<RunnerData[]>
  /** null = not (or no longer) your trainee. */
  plan(traineeId: string): Promise<TraineePlan | null>
  prepareWeek(traineeId: string, week: WeekPlan): Promise<boolean>
  saveSession(weekId: string, date: string, session: SessionEdit): Promise<boolean>
  removeSession(weekId: string, date: string): Promise<boolean>
}

/** Ids go into the web address, which has a length limit. */
const PEOPLE_PER_QUESTION = 50
// No notes or splits: the dashboard doesn't show them, so they aren't sent.
const RUN_COLUMNS =
  'id, account_id, date, distance_km, duration_s, type, effort, focus, source, created_at'

const groupBy = (rows: Row[], key: string) => {
  const groups = new Map<unknown, Row[]>()
  for (const r of rows) groups.set(r[key], [...(groups.get(r[key]) ?? []), r])
  return groups
}

function toTrainee(account: Row, avatar: Row | undefined, sex: unknown): Trainee {
  return {
    id: String(account.id),
    nickname: String(account.nickname),
    realName: String(account.real_name ?? ''),
    look: avatar ? lookFromRow(avatar) : toLook({}),
    ...(sex === 'women' || sex === 'men' ? { sex } : {}),
  }
}

export function createCoachDesk(db: SupabaseClient, coachId: string): CoachDesk {
  const people = async (ids: string[]): Promise<Trainee[]> => {
    if (!ids.length) return []
    const [accounts, avatars, profiles] = await Promise.all([
      db.from('account').select('id, nickname, real_name').in('id', ids),
      db.from('avatar').select('*').in('account_id', ids),
      // Only for which runner variant to draw: a failure here must not hide the trainees.
      db.from('runner_profile').select('account_id, sex').in('account_id', ids),
    ])
    if (accounts.error) throw new Error(accounts.error.message)
    if (avatars.error) throw new Error(avatars.error.message)
    return (accounts.data as Row[])
      .map((a) =>
        toTrainee(
          a,
          (avatars.data as Row[]).find((v) => v.account_id === a.id),
          ((profiles.data ?? []) as Row[]).find((p) => p.account_id === a.id)?.sex,
        ),
      )
      .sort((a, b) => a.nickname.localeCompare(b.nickname))
  }
  /** Asked every time: an ended coaching must disappear, not stay in memory. */
  const activeIds = async (): Promise<string[]> => {
    const { data, error } = await db
      .from('coaching')
      .select('trainee_id')
      .eq('coach_id', coachId)
      .eq('status', 'active')
    if (error) throw new Error(error.message)
    return (data as Row[]).map((r) => String(r.trainee_id))
  }
  const ask = async (name: string, args: Row): Promise<boolean> => {
    const { error } = await db.rpc(name, { ...args, p_today: todayIso() })
    return !error
  }
  const overviewOf = async (since: Map<string, string>, today: string): Promise<RunnerData[]> => {
    const ids = [...since.keys()]
    const [trainees, profiles, avatars, runRows, weekRows] = await Promise.all([
      people(ids),
      db.from('runner_profile').select('*').in('account_id', ids),
      db.from('avatar').select('*').in('account_id', ids),
      readPages((from, to) =>
        db
          .from('run')
          .select(RUN_COLUMNS)
          .in('account_id', ids)
          .gte('date', addDays(today, -COACH_DASHBOARD.runDays))
          .order('date')
          .order('id')
          .range(from, to),
      ),
      readPages((from, to) =>
        db
          .from('plan_week')
          .select('id, account_id, week_start, plan_session(*)')
          .in('account_id', ids)
          .gte('week_start', mondayOf(addDays(today, -COACH_DASHBOARD.missed.windowDays)))
          .lte('week_start', mondayOf(today))
          .order('week_start')
          .order('id')
          .range(from, to),
      ),
    ])
    if (profiles.error) throw new Error(profiles.error.message)
    if (avatars.error) throw new Error(avatars.error.message)
    const runsOf = groupBy(runRows, 'account_id')
    const weeksOf = groupBy(weekRows, 'account_id')
    return trainees.flatMap((trainee): RunnerData[] => {
      const { id } = trainee
      const row = (profiles.data as Row[]).find((p) => p.account_id === id)
      if (!row) return []
      const avatar = (avatars.data as Row[]).find((a) => a.account_id === id) ?? null
      const runs = (runsOf.get(id) ?? []).map(rowToRun).filter((r): r is Run => r !== null)
      const profile = rowsToProfile(row, avatar, runs, today)
      const weeks = (weeksOf.get(id) ?? []).map((w) =>
        rowsToWeek(String(w.week_start), (w.plan_session ?? []) as Row[], profile),
      )
      return [{ trainee, profile, runs, weeks, coachedSince: since.get(id) ?? today, today }]
    })
  }
  return {
    trainees: async () => people(await activeIds()),
    overview: async () => {
      const today = todayIso()
      const { data, error } = await db
        .from('coaching')
        .select('trainee_id, started_at')
        .eq('coach_id', coachId)
        .eq('status', 'active')
      if (error) throw new Error(error.message)
      const pairs = (data as Row[]).map((r): [string, string] => [
        String(r.trainee_id),
        todayIso(new Date(String(r.started_at))), // the coach's local day
      ])
      const groups: [string, string][][] = []
      for (let i = 0; i < pairs.length; i += PEOPLE_PER_QUESTION) {
        groups.push(pairs.slice(i, i + PEOPLE_PER_QUESTION))
      }
      const all = await Promise.all(groups.map((g) => overviewOf(new Map(g), today)))
      return all.flat().sort((a, b) => a.trainee.nickname.localeCompare(b.trainee.nickname))
    },
    plan: async (id) => {
      if (!(await activeIds()).includes(id)) return null
      const [[trainee], profiles, avatar, runRows] = await Promise.all([
        people([id]),
        db.from('runner_profile').select('*').eq('account_id', id).maybeSingle(),
        db.from('avatar').select('*').eq('account_id', id).maybeSingle(),
        readAll(db, 'run', 'date', id),
      ])
      if (profiles.error) throw new Error(profiles.error.message)
      if (avatar.error) throw new Error(avatar.error.message)
      if (!trainee || !profiles.data) return null
      const runs = runRows.map(rowToRun).filter((r): r is Run => r !== null)
      const today = todayIso()
      const profile = rowsToProfile(profiles.data as Row, avatar.data as Row | null, runs, today)
      return { trainee, profile, runs, weeks: await loadWeeks(db, id, mondayOf(today), profile) }
    },
    prepareWeek: (id, week) =>
      ask('coach_prepare_week', { p_trainee: id, p_week: weekToRow(week) }),
    saveSession: (weekId, date, s) =>
      ask('coach_save_session', {
        p_week: weekId,
        p_date: date,
        p_kind: s.kind,
        p_title: s.title,
        p_detail: s.detail,
        p_target_km: s.targetKm ?? null,
        p_target_min: s.targetMin ?? null,
        p_focus: s.kind === 'quality' ? (s.focus ?? null) : null,
      }),
    removeSession: (weekId, date) => ask('coach_remove_session', { p_week: weekId, p_date: date }),
  }
}
