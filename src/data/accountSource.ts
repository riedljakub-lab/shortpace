import type { SupabaseClient } from '@supabase/supabase-js'
import { todayIso } from '../domain/dates'
import type { Profile, Run } from '../domain/types'
import { sortRunsNewestFirst } from '../storage/runSchema'
import type { DataSource, Rewards } from './dataSource'
import { createChatDesk } from './chatDesk'
import { createInviteDesk } from './inviteDesk'
import { createCoachDesk } from './coachDesk'
import {
  historyFrom,
  loadWeeks,
  missingWeeks,
  readWeekRows,
  rowsToEvents,
  rowsToWallet,
  rowsToWeeks,
  weekToRow,
} from './ledger'
import { readAll, rowsToProfile, rowToRun, runToRow } from './rows'

type Row = Record<string, unknown>

export function profileToRow(p: Profile): Row {
  const row: Row = {
    birth_year: Number(p.createdAt.slice(0, 4)) - p.age,
    // Distance and start date are missing on purpose: only the server changes those.
    run_days: p.runDays,
    long_run_day: p.longRunDay,
    longest_run_km: p.longestRunKm30d,
    can_run_30_min: p.canRun30Min,
    ran_regularly_3_months: p.ranRegularly3Months,
    baseline: p.baseline,
    goal_pace_s: p.goalPaceSecPerKm,
  }
  if (p.sex !== 'unspecified') row.sex = p.sex // races need M or W: keep what the account has
  return row
}

export function changedColumns(next: Profile, previous: Profile | null): Row {
  const before = previous ? profileToRow(previous) : {}
  return Object.fromEntries(
    Object.entries(profileToRow(next)).filter(
      ([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k]),
    ),
  )
}

/** Throws if anything can't be loaded: half-loaded data would look like lost data. */
export async function loadAccount(db: SupabaseClient, userId: string): Promise<DataSource> {
  const one = async (table: string, key: string) => {
    const { data, error } = await db.from(table).select('*').eq(key, userId).maybeSingle()
    if (error) throw new Error(error.message)
    return data as Row | null
  }
  const all = (table: string, sortBy: string) => readAll(db, table, sortBy, userId)
  const loadRuns = async () => {
    const runs = (await all('run', 'date')).map(rowToRun)
    if (runs.some((r) => r === null)) throw new Error('A saved run could not be read')
    return sortRunsNewestFirst(runs.filter((r): r is Run => r !== null))
  }
  const today = todayIso()
  const since = historyFrom(today)
  const call = async (name: string, args: Row) => {
    const { error } = await db.rpc(name, args)
    if (error) throw new Error(error.message)
  }
  const readRewards = async (): Promise<Rewards> => {
    const rows = await all('ledger_entry', 'earned_on')
    return { events: rowsToEvents(rows), wallet: rowsToWallet(rows) }
  }
  const settleNow = async (): Promise<Rewards> => {
    await call('settle_rewards', { p_today: todayIso() })
    return readRewards()
  }

  // Everything is asked for at once: each question that waits for another costs a round trip.
  const [account, avatar, profileRow, runs, badges, stored, weekRows, paid] = await Promise.all([
    one('account', 'id'),
    one('avatar', 'account_id'),
    one('runner_profile', 'account_id'),
    loadRuns(),
    db
      .from('badge')
      .select('id')
      .then(({ data, error }) => {
        if (error) throw new Error(error.message)
        return (data as Row[]).map((b) => String(b.id))
      }),
    all('plan_week', 'week_start'), // every week ever, to see which were never saved
    readWeekRows(db, userId, since),
    readRewards(),
  ])
  const profile = profileRow ? rowsToProfile(profileRow, avatar, runs, today) : null
  let seen = (account?.last_seen_level as number | null | undefined) ?? null

  // Save weeks that don't exist yet, then pay rewards (they depend on the saved weeks).
  let weeks: DataSource['weeks'] = []
  let rewards = paid
  let settled: DataSource['settled']
  if (profile) {
    const missing = missingWeeks(
      profile,
      runs,
      new Set(stored.map((w) => String(w.week_start))),
      today,
    )
    if (missing.length) {
      await call('save_plan_weeks', { p_weeks: missing.map(weekToRow), p_today: today })
    }
    weeks = rowsToWeeks(missing.length ? await readWeekRows(db, userId, since) : weekRows, profile)
    // Back again: show what is already paid at once, this visit's rewards follow. A first visit
    // waits, so nobody "levels up" in front of their eyes just because the pay was still on its way.
    if (seen === null) rewards = await settleNow()
    else settled = settleNow().catch(() => null)
  }

  return {
    kind: 'account',
    profile,
    runs,
    weeks,
    coach: createCoachDesk(db, userId),
    invites: createInviteDesk(db, userId),
    chat: createChatDesk(db, userId),
    events: rewards.events,
    wallet: rewards.wallet,
    settled,
    bank: {
      settle: () => settleNow().catch(() => null),
      buyRunner: async (id) => {
        const { error } = await db.rpc('buy_runner', { p_item: id, p_today: todayIso() })
        return !error
      },
      wearRunner: async (id) => {
        const { data, error } = await db
          .from('avatar')
          .update({ runner: id })
          .eq('account_id', userId)
          .select('account_id')
        return !error && data.length === 1
      },
      loadWeeks: async () =>
        profile ? loadWeeks(db, userId, historyFrom(todayIso()), profile).catch(() => null) : null,
      switchDistance: async (to) => {
        const { error } = await db.rpc('switch_distance', { p_to: to, p_today: todayIso() })
        return !error
      },
      exportAll: async () => {
        const { data, error } = await db.rpc('export_my_data')
        return error || data === null || typeof data !== 'object' ? null : data
      },
      updateProfile: async (changes) => {
        const { error } = await db.rpc('update_my_profile', { p: changes })
        if (!error) return 'saved'
        if (error.code === '23505') return 'nickname-taken'
        return error.code === 'P0001' ? 'has-trainees' : 'failed'
      },
    },
    lastSeenLevel: () => seen,
    setLastSeenLevel: (level) => {
      seen = level
      // Best effort: if it fails, the celebration simply shows again another time.
      void db.from('account').update({ last_seen_level: level }).eq('id', userId).then()
    },
    saveProfile: async (next, previous) => {
      const changes = changedColumns(next, previous)
      if (!Object.keys(changes).length) return true
      const { data, error } = await db
        .from('runner_profile')
        .update(changes)
        .eq('account_id', userId)
        .select('account_id')
      return !error && data.length === 1
    },
    deleteProfile: () => undefined, // deleting an account is a separate, careful step (V11)
    addRuns: async (added) => {
      const rows = added.map((r) => ({ ...runToRow(r), id: r.id, account_id: userId }))
      const { error } = await db.from('run').upsert(rows, { onConflict: 'id' })
      return !error
    },
    deleteRun: async (id) => {
      // Already gone (a lost reply, another tab) is fine: that is what was asked for.
      const { error } = await db.from('run').delete().eq('id', id).eq('account_id', userId)
      return !error
    },
    replaceAll: async (profile, next) => {
      const { error } = await db.rpc('replace_my_data', {
        p_runs: next.map(runToRow),
        p_profile: profile ? profileToRow(profile) : null,
      })
      return !error
    },
    saveWallet: () => false, // the server's ledger decides, see `bank`
    badges,
    clearKept: () => undefined, // an account keeps its badges for good
    keepBadges: (ids) => {
      void db.rpc('keep_badges', { p_ids: ids, p_today: todayIso() }).then()
    },
  }
}
