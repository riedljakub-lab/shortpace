import type { SupabaseClient } from '@supabase/supabase-js'
import { toLook, type Look } from '../config/look'
import type { Sex } from '../domain/types'

export type InviteStatus =
  | 'ok' // can be accepted
  | 'accepted' // already done: this coach coaches you
  | 'has-coach'
  | 'own'
  | 'used'
  | 'cancelled'
  | 'expired'
  | 'not-found'
  | 'too-many'
  | 'no-account'

export interface Invite {
  status: InviteStatus
  coach: { nickname: string; realName: string } | null
}
export interface MyCoach {
  coachingId: string
  nickname: string
  realName: string
  /** Your coach's other runners see your nickname and runner. */
  shownToSquad: boolean
}
/** A head in your squad: only what everyone in it may see. */
export interface SquadHead {
  nickname: string
  look: Look
  sex?: Sex
  coach: boolean
}
export interface OpenInvitation {
  id: string
  label: string
  createdAt: string
  expiresAt: string
  expired: boolean
}
export type Created = { code: string; expiresAt: string } | 'too-many' | 'failed'

/** Invitations, for both sides. Functions that read throw when the server can't be reached. */
export interface InviteDesk {
  // runner
  preview(code: string): Promise<Invite>
  accept(code: string): Promise<InviteStatus | 'failed'>
  myCoach(): Promise<MyCoach | null>
  /** Your coach and the teammates who show themselves; empty without a coach. */
  squad(): Promise<SquadHead[]>
  setShownToSquad(shown: boolean): Promise<boolean>
  // coach
  create(label: string): Promise<Created>
  open(): Promise<OpenInvitation[]>
  cancel(id: string): Promise<boolean>
  coachingWith(traineeId: string): Promise<string | null>
  /** Both sides. True also when it had already ended. */
  end(coachingId: string): Promise<boolean>
}

/** Goes up when the wording on the accept screen changes. Stored with every consent. */
/** 2: badges and streaks added to what a coach won't see (V10b). 3: the squad sees you. */
export const CONSENT_VERSION = 3

type Row = Record<string, unknown>
const STATUSES: readonly InviteStatus[] = [
  'ok',
  'accepted',
  'has-coach',
  'own',
  'used',
  'cancelled',
  'expired',
  'not-found',
  'too-many',
  'no-account',
]
const toStatus = (v: unknown): InviteStatus => {
  const known = STATUSES.find((s) => s === v)
  if (!known) throw new Error('Unknown answer')
  return known
}

export function createInviteDesk(db: SupabaseClient, me: string): InviteDesk {
  const activeId = async (column: 'coach_id' | 'trainee_id', filter: [string, string][]) => {
    let q = db
      .from('coaching')
      .select('id, coach_id, squad_visible')
      .eq(column, me)
      .eq('status', 'active')
    for (const [col, value] of filter) q = q.eq(col, value)
    const { data, error } = await q.maybeSingle()
    if (error) throw new Error(error.message)
    return data as Row | null
  }
  return {
    preview: async (code) => {
      const { data, error } = await db.rpc('preview_invitation', { p_code: code })
      if (error) throw new Error(error.message)
      const row = (data as Row[])[0]
      return {
        status: toStatus(row?.status),
        coach: row?.coach_nickname
          ? { nickname: String(row.coach_nickname), realName: String(row.coach_real_name ?? '') }
          : null,
      }
    },
    accept: async (code) => {
      const { data, error } = await db.rpc('accept_invitation', {
        p_code: code,
        p_consent: CONSENT_VERSION,
      })
      return error ? 'failed' : toStatus(data)
    },
    myCoach: async () => {
      const coaching = await activeId('trainee_id', [])
      if (!coaching) return null
      const { data, error } = await db
        .from('account')
        .select('nickname, real_name')
        .eq('id', coaching.coach_id)
        .maybeSingle()
      if (error) throw new Error(error.message)
      const row = data as Row | null
      return {
        coachingId: String(coaching.id),
        nickname: String(row?.nickname ?? 'Your coach'),
        realName: String(row?.real_name ?? ''),
        shownToSquad: coaching.squad_visible === true,
      }
    },
    squad: async () => {
      const { data, error } = await db.rpc('my_squad')
      if (error) throw new Error(error.message)
      return (data as Row[]).map((r) => ({
        nickname: String(r.nickname),
        look: toLook({ runner: r.runner }),
        ...(r.sex === 'women' || r.sex === 'men' ? { sex: r.sex as Sex } : {}),
        coach: r.is_coach === true,
      }))
    },
    setShownToSquad: async (shown) => {
      const { error } = await db.rpc('set_squad_visible', { p_visible: shown })
      return !error
    },
    create: async (label) => {
      const { data, error } = await db.rpc('create_invitation', { p_label: label })
      if (error) return error.code === '54000' ? 'too-many' : 'failed'
      const row = (data as Row[])[0]
      return row ? { code: String(row.code), expiresAt: String(row.expires_at) } : 'failed'
    },
    open: async () => {
      const { data, error } = await db.rpc('my_invitations')
      if (error) throw new Error(error.message)
      return (data as Row[]).map((r) => ({
        id: String(r.id),
        label: String(r.label),
        createdAt: String(r.created_at),
        expiresAt: String(r.expires_at),
        expired: r.expired === true,
      }))
    },
    cancel: async (id) => {
      const { error } = await db.rpc('cancel_invitation', { p_id: id })
      return !error
    },
    coachingWith: async (traineeId) => {
      const row = await activeId('coach_id', [['trainee_id', traineeId]])
      return row ? String(row.id) : null
    },
    end: async (coachingId) => {
      const { error } = await db.rpc('end_coaching', { coaching_id: coachingId })
      if (!error) return true
      // Refused: already over (a lost reply, or the other side was faster)? Then it's done.
      const { data, error: unknown } = await db
        .from('coaching')
        .select('id')
        .eq('id', coachingId)
        .eq('status', 'active')
        .maybeSingle()
      return !unknown && !data
    },
  }
}
