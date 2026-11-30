import type { SupabaseClient } from '@supabase/supabase-js'
import { CATEGORY_IDS } from '../config/terrain'
import { toLook } from '../config/look'
import { fitnessFromRuns } from '../domain/novice'
import { mondayOf, todayIso } from '../domain/dates'
import type { Profile, Run } from '../domain/types'
import { parseRun, sortRunsNewestFirst } from '../storage/runSchema'
import type { DataSource, Rewards } from './dataSource'
import { missingWeeks, rowsToEvents, rowsToWallet, rowsToWeek, weekToRow } from './ledger'

type Row = Record<string, unknown>
const PAGE = 1000 // the API returns at most 1000 rows at a time

export function runToRow(r: Run): Row {
  return {
    date: r.date,
    distance_km: r.distanceKm,
    duration_s: Math.round(r.durationSec),
    elevation_gain_m: r.elevationGainM ?? null,
    type: r.type,
    effort: r.effort,
    avg_hr: r.avgHeartRate === undefined ? null : Math.round(r.avgHeartRate),
    max_hr: r.maxHeartRate === undefined ? null : Math.round(r.maxHeartRate),
    notes: r.notes ?? null,
    splits: r.splitsSecPerKm?.map(Math.round) ?? null,
    source: r.source,
    created_at: r.createdAt,
  }
}

export function rowToRun(row: Row): Run | null {
  return parseRun({
    id: row.id,
    date: row.date,
    distanceKm: Number(row.distance_km),
    durationSec: row.duration_s,
    type: row.type,
    effort: row.effort,
    source: row.source,
    createdAt: row.created_at,
    elevationGainM: row.elevation_gain_m ?? undefined,
    avgHeartRate: row.avg_hr ?? undefined,
    maxHeartRate: row.max_hr ?? undefined,
    notes: row.notes ?? undefined,
    splitsSecPerKm: row.splits ?? undefined,
  })
}

export function rowsToProfile(p: Row, avatar: Row | null, runs: Run[], today: string): Profile {
  const derived = fitnessFromRuns(runs, today)
  return {
    look: toLook({
      body: avatar?.body,
      runnerClass: avatar?.class,
      skin: avatar?.skin,
      hair: avatar?.hair,
      hairColor: avatar?.hair_color,
      facialHair: avatar?.facial_hair,
      shirtColor: avatar?.shirt_color,
      shoeType: avatar?.shoe_type,
      shoeColor: avatar?.shoe_color,
    }),
    category: CATEGORY_IDS.find((c) => c === p.category) ?? 'universal',
    distanceClass: p.distance_class as Profile['distanceClass'],
    classChosenOn: String(p.class_chosen_on),
    sex: p.sex as Profile['sex'],
    age: Number(today.slice(0, 4)) - Number(p.birth_year),
    runDays: p.run_days as Profile['runDays'],
    longRunDay: p.long_run_day as Profile['longRunDay'],
    longestRunKm30d: Number(p.longest_run_km ?? 0),
    // null = never answered (imported data): work it out from the runs.
    canRun30Min: (p.can_run_30_min as boolean | null) ?? derived.canRun30Min,
    ranRegularly3Months:
      (p.ran_regularly_3_months as boolean | null) ?? derived.ranRegularly3Months,
    baseline: p.baseline as Profile['baseline'],
    goalPaceSecPerKm: Number(p.goal_pace_s),
    // Age and createdAt must be from the same year, or a backup would change the birth year.
    createdAt: `${today}T00:00:00.000Z`,
  }
}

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
  /** Every row, page by page. */
  const all = async (table: string, sortBy: string) => {
    const rows: Row[] = []
    for (;;) {
      // Always filter by account: a coach may READ trainees' runs, but these screens are "mine".
      const { data, error } = await db
        .from(table)
        .select('*')
        .eq('account_id', userId)
        .order(sortBy, { ascending: false })
        .order('id')
        .range(rows.length, rows.length + PAGE - 1)
      if (error) throw new Error(error.message)
      rows.push(...((data ?? []) as Row[]))
      if (!data || data.length < PAGE) break
    }
    return rows
  }
  const loadRuns = async () => {
    const runs = (await all('run', 'date')).map(rowToRun)
    if (runs.some((r) => r === null)) throw new Error('A saved run could not be read')
    return sortRunsNewestFirst(runs.filter((r): r is Run => r !== null))
  }
  const [account, avatar, profileRow, runs] = await Promise.all([
    one('account', 'id'),
    one('avatar', 'account_id'),
    one('runner_profile', 'account_id'),
    loadRuns(),
  ])
  const today = todayIso()
  const profile = profileRow ? rowsToProfile(profileRow, avatar, runs, today) : null

  const call = async (name: string, args: Row) => {
    const { error } = await db.rpc(name, args)
    if (error) throw new Error(error.message)
  }
  const settleNow = async (): Promise<Rewards> => {
    await call('settle_rewards', { p_today: todayIso() })
    const [rows, now] = await Promise.all([
      all('ledger_entry', 'earned_on'),
      one('avatar', 'account_id'),
    ])
    return { events: rowsToEvents(rows), wallet: rowsToWallet(rows, now?.shorts_style) }
  }

  // Save weeks that don't exist yet, then pay rewards (they depend on the saved weeks).
  let week: DataSource['week'] = null
  let rewards: Rewards = { events: [], wallet: rowsToWallet([], null) }
  if (profile) {
    let stored = await all('plan_week', 'week_start')
    const missing = missingWeeks(
      profile,
      runs,
      new Set(stored.map((w) => String(w.week_start))),
      today,
    )
    if (missing.length) {
      await call('save_plan_weeks', { p_weeks: missing.map(weekToRow), p_today: today })
      stored = await all('plan_week', 'week_start')
    }
    const current = stored.find((w) => w.week_start === mondayOf(today))
    if (current) {
      const { data, error } = await db
        .from('plan_session')
        .select('*')
        .eq('plan_week_id', current.id)
        .order('date')
      if (error) throw new Error(error.message)
      week = rowsToWeek(mondayOf(today), data as Row[], profile)
    }
    rewards = await settleNow()
  }
  let seen = (account?.last_seen_level as number | null | undefined) ?? null

  return {
    kind: 'account',
    profile,
    runs,
    week,
    events: rewards.events,
    wallet: rewards.wallet,
    bank: {
      settle: () => settleNow().catch(() => null),
      buyShorts: async (id) => {
        const { error } = await db.rpc('buy_shorts', { p_item: id, p_today: todayIso() })
        return !error
      },
      wearShorts: async (id) => {
        const { data, error } = await db
          .from('avatar')
          .update({ shorts_style: id })
          .eq('account_id', userId)
          .select('account_id')
        return !error && data.length === 1
      },
      switchDistance: async (to) => {
        const { error } = await db.rpc('switch_distance', { p_to: to, p_today: todayIso() })
        return !error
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
  }
}
