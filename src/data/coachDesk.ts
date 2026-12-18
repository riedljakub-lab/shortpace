import type { SupabaseClient } from '@supabase/supabase-js'
import { toLook, type Look } from '../config/look'
import { COACH_DASHBOARD } from '../config/coachDashboard'
import { addDays, mondayOf, todayIso } from '../domain/dates'
import type { OverviewInput } from '../domain/coachOverview'
import type { PlannedSession, WeekPlan } from '../domain/plan'
import type { SessionTemplate, TemplateEdit, TagId } from '../domain/template'
import type { Profile, Run, Sex } from '../domain/types'
import { lookFromRow, readAll, readPages, rowsToProfile, rowToRun } from './rows'
import { historyFrom, loadWeeks, rowsToWeek, weekToRow } from './ledger'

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
  'kind' | 'title' | 'detail' | 'targetKm' | 'targetMin' | 'focus' | 'hrMin' | 'hrMax' | 'upM'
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
  /** Your template library, by name. Throws when the server can't be reached. */
  templates(): Promise<SessionTemplate[]>
  /** A new one without an id. */
  saveTemplate(template: TemplateEdit, id?: string): Promise<boolean>
  removeTemplate(id: string): Promise<boolean>
}

/** Ids go into the web address, which has a length limit. */
const PEOPLE_PER_QUESTION = 50
/** How long the squad's numbers are shown again without asking. */
export const FRESH_MS = 60_000
// No notes or splits: the dashboard doesn't show them, so they aren't sent.
const RUN_COLUMNS =
  'id, account_id, date, distance_km, duration_s, type, effort, focus, source, created_at'

const TEMPLATE_TAGS: readonly string[] = [
  'zone2',
  'long',
  'intervals',
  'hills',
  'sprints',
  'race',
  'strength',
  'rest',
]
const num = (v: unknown) => (v === null || v === undefined ? undefined : Number(v))

function rowToTemplate(r: Row): SessionTemplate | null {
  if (!TEMPLATE_TAGS.includes(String(r.tag))) return null
  const t: SessionTemplate = {
    id: String(r.id),
    tag: r.tag as TagId,
    title: String(r.title),
    detail: String(r.detail ?? ''),
  }
  const set = (key: 'targetKm' | 'targetMin' | 'hrMin' | 'hrMax' | 'upM', v: unknown) => {
    const n = num(v)
    if (n !== undefined && Number.isFinite(n)) t[key] = n
  }
  set('targetKm', r.target_km)
  set('targetMin', r.target_min)
  set('hrMin', r.target_hr_min)
  set('hrMax', r.target_hr_max)
  set('upM', r.target_up_m)
  return t
}

const templateToRow = (t: TemplateEdit) => ({
  tag: t.tag,
  title: t.title,
  detail: t.detail,
  target_km: t.targetKm ?? null,
  target_min: t.targetMin ?? null,
  target_hr_min: t.hrMin ?? null,
  target_hr_max: t.hrMax ?? null,
  target_up_m: t.upM ?? null,
})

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
  const people = async (ids: string[]) => {
    const [accounts, avatars, profiles] = await Promise.all([
      db.from('account').select('id, nickname, real_name').in('id', ids),
      db.from('avatar').select('*').in('account_id', ids),
      db.from('runner_profile').select('*').in('account_id', ids),
    ])
    if (accounts.error) throw new Error(accounts.error.message)
    if (avatars.error) throw new Error(avatars.error.message)
    const avatarOf = new Map((avatars.data as Row[]).map((a) => [a.account_id, a]))
    const profileOf = new Map(((profiles.data ?? []) as Row[]).map((p) => [p.account_id, p]))
    return {
      list: (accounts.data as Row[])
        .map((a) => toTrainee(a, avatarOf.get(a.id), profileOf.get(a.id)?.sex))
        .sort((a, b) => a.nickname.localeCompare(b.nickname)),
      avatarOf,
      profileOf,
      // Not thrown here: for a list of names, only the runner's variant needs the profile.
      profilesFailed: profiles.error?.message,
    }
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
  let kept: { squad: string; at: number; data: RunnerData[] } | undefined
  let edits = 0
  /** Every change to a plan. Afterwards the squad's numbers are loaded fresh. */
  const ask = async (name: string, args: Row): Promise<boolean> => {
    const { error } = await db.rpc(name, { ...args, p_today: todayIso() })
    kept = undefined
    edits++
    return !error
  }
  const overviewOf = async (since: Map<string, string>, today: string): Promise<RunnerData[]> => {
    const ids = [...since.keys()]
    const [{ list, avatarOf, profileOf, profilesFailed }, runRows, weekRows] = await Promise.all([
      people(ids),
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
          .gte('week_start', historyFrom(today))
          .lte('week_start', mondayOf(today))
          .order('week_start')
          .order('id')
          .range(from, to),
      ),
    ])
    if (profilesFailed) throw new Error(profilesFailed)
    const runsOf = groupBy(runRows, 'account_id')
    const weeksOf = groupBy(weekRows, 'account_id')
    return list.flatMap((trainee): RunnerData[] => {
      const { id } = trainee
      const row = profileOf.get(id)
      if (!row) return []
      const avatar = avatarOf.get(id) ?? null
      const runs = (runsOf.get(id) ?? []).map(rowToRun).filter((r): r is Run => r !== null)
      const profile = rowsToProfile(row, avatar, runs, today)
      const weeks = (weeksOf.get(id) ?? []).map((w) =>
        rowsToWeek(String(w.week_start), (w.plan_session ?? []) as Row[], profile),
      )
      return [{ trainee, profile, runs, weeks, coachedSince: since.get(id) ?? today, today }]
    })
  }
  return {
    trainees: async () => {
      const ids = await activeIds()
      return ids.length ? (await people(ids)).list : []
    },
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
      // Who is asked every time, so an ended coaching disappears at once. Their numbers are big
      // and may be a minute old: coming back to the tab or the next page shows them straight away.
      const squad = JSON.stringify([today, [...pairs].sort()])
      if (kept?.squad === squad && Date.now() - kept.at < FRESH_MS) return kept.data
      const edit = edits
      const groups: [string, string][][] = []
      for (let i = 0; i < pairs.length; i += PEOPLE_PER_QUESTION) {
        groups.push(pairs.slice(i, i + PEOPLE_PER_QUESTION))
      }
      const all = await Promise.all(groups.map((g) => overviewOf(new Map(g), today)))
      const fresh = all.flat().sort((a, b) => a.trainee.nickname.localeCompare(b.trainee.nickname))
      // A plan changed while this was loading? Then it may already be old.
      if (edit === edits) kept = { squad, at: Date.now(), data: fresh }
      return fresh
    },
    plan: async (id) => {
      if (!(await activeIds()).includes(id)) return null
      const [{ list, avatarOf, profileOf, profilesFailed }, runRows] = await Promise.all([
        people([id]),
        readAll(db, 'run', 'date', id),
      ])
      if (profilesFailed) throw new Error(profilesFailed)
      const [trainee] = list
      const row = profileOf.get(id)
      if (!trainee || !row) return null
      const runs = runRows.map(rowToRun).filter((r): r is Run => r !== null)
      const today = todayIso()
      const profile = rowsToProfile(row, avatarOf.get(id) ?? null, runs, today)
      return { trainee, profile, runs, weeks: await loadWeeks(db, id, historyFrom(today), profile) }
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
        p_hr_min: s.hrMin ?? null,
        p_hr_max: s.hrMax ?? null,
        p_up_m: s.upM ?? null,
      }),
    removeSession: (weekId, date) => ask('coach_remove_session', { p_week: weekId, p_date: date }),
    // The database shows each coach only their own, and fills in whose a new one is.
    templates: async () => {
      const { data, error } = await db.from('session_template').select('*').order('title')
      if (error) throw new Error(error.message)
      return (data as Row[]).map(rowToTemplate).filter((t): t is SessionTemplate => t !== null)
    },
    saveTemplate: async (t, id) => {
      const row = templateToRow(t)
      const { error } = id
        ? await db.from('session_template').update(row).eq('id', id)
        : await db.from('session_template').insert(row)
      return !error
    },
    removeTemplate: async (id) => {
      const { error } = await db.from('session_template').delete().eq('id', id)
      return !error
    },
  }
}
