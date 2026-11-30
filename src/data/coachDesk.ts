import type { SupabaseClient } from '@supabase/supabase-js'
import { shortsStyle, SHORTS_STYLE_IDS, type ShortsStyleId } from '../config/cosmetics'
import { toLook, type Look } from '../config/look'
import { mondayOf, todayIso } from '../domain/dates'
import type { PlannedSession, WeekPlan } from '../domain/plan'
import type { Profile, Run } from '../domain/types'
import { lookFromRow, readAll, rowsToProfile, rowToRun } from './rows'
import { loadWeeks, weekToRow } from './ledger'

type Row = Record<string, unknown>

export interface Trainee {
  id: string
  nickname: string
  realName: string
  look: Look
  shorts: ShortsStyleId
}

export interface TraineePlan {
  trainee: Trainee
  profile: Profile
  runs: Run[]
  /** Stored weeks from this one on. */
  weeks: WeekPlan[]
}

export type SessionEdit = Pick<
  PlannedSession,
  'kind' | 'title' | 'detail' | 'targetKm' | 'targetMin'
>

/** Everything a coach can do. The database checks every call; this only asks. */
export interface CoachDesk {
  /** Throws when the server can't be reached. */
  trainees(): Promise<Trainee[]>
  /** null = not (or no longer) your trainee. */
  plan(traineeId: string): Promise<TraineePlan | null>
  prepareWeek(traineeId: string, week: WeekPlan): Promise<boolean>
  saveSession(weekId: string, date: string, session: SessionEdit): Promise<boolean>
  removeSession(weekId: string, date: string): Promise<boolean>
}

function toTrainee(account: Row, avatar: Row | undefined): Trainee {
  const shorts = SHORTS_STYLE_IDS.find((id) => id === avatar?.shorts_style)
  return {
    id: String(account.id),
    nickname: String(account.nickname),
    realName: String(account.real_name),
    look: avatar ? lookFromRow(avatar) : toLook({}),
    shorts: shorts ?? shortsStyle('charcoal').id,
  }
}

export function createCoachDesk(db: SupabaseClient, coachId: string): CoachDesk {
  const people = async (ids: string[]): Promise<Trainee[]> => {
    if (!ids.length) return []
    const [accounts, avatars] = await Promise.all([
      db.from('account').select('id, nickname, real_name').in('id', ids),
      db.from('avatar').select('*').in('account_id', ids),
    ])
    if (accounts.error) throw new Error(accounts.error.message)
    if (avatars.error) throw new Error(avatars.error.message)
    return (accounts.data as Row[])
      .map((a) =>
        toTrainee(
          a,
          (avatars.data as Row[]).find((v) => v.account_id === a.id),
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
  return {
    trainees: async () => people(await activeIds()),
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
      }),
    removeSession: (weekId, date) => ask('coach_remove_session', { p_week: weekId, p_date: date }),
  }
}
