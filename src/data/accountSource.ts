import type { SupabaseClient } from '@supabase/supabase-js'
import type { AvatarId } from '../config/avatars'
import type { PersonaId } from '../config/personas'
import { addDays, todayIso } from '../domain/dates'
import type { Profile, Run } from '../domain/types'
import { parseRun, sortRunsNewestFirst } from '../storage/runSchema'
import { createWalletRepository, WALLET_KEY, type KeyValueStore } from '../storage/storage'
import type { DataSource } from './dataSource'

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
    notes: row.notes ?? undefined,
    splitsSecPerKm: row.splits ?? undefined,
  })
}

// Until the V4 avatar editor and classes, show the closest old look and persona.
const PERSONA: Record<string, PersonaId> = {
  'trail-runner': 'trail-goat',
  street: 'cloud-shoe-bro',
  gym: 'gym-girlie',
  marathon: 'track-rat',
  'old-shirt': 'weekend-warrior',
}

export function rowsToProfile(p: Row, avatar: Row | null, runs: Run[], today: string): Profile {
  const recent = runs.filter((r) => r.date >= addDays(today, -90))
  const look: AvatarId = avatar?.body === 'female' ? 'look-6' : 'look-4'
  return {
    avatarId: look,
    persona: PERSONA[String(avatar?.class)] ?? 'weekend-warrior',
    distanceClass: p.distance_class as Profile['distanceClass'],
    classChosenOn: String(p.class_chosen_on),
    sex: p.sex as Profile['sex'],
    age: Number(today.slice(0, 4)) - Number(p.birth_year),
    hasInjury: false, // no longer asked or stored (V4)
    runDays: p.run_days as Profile['runDays'],
    longRunDay: p.long_run_day as Profile['longRunDay'],
    longestRunKm30d: Number(p.longest_run_km ?? 0),
    // null = never answered (imported data): work it out from the runs. PLACEHOLDER rules.
    canRun30Min: (p.can_run_30_min as boolean | null) ?? runs.some((r) => r.durationSec >= 1800),
    ranRegularly3Months: (p.ran_regularly_3_months as boolean | null) ?? recent.length >= 10,
    baseline: p.baseline as Profile['baseline'],
    goalPaceSecPerKm: Number(p.goal_pace_s),
    // Age and createdAt must be from the same year, or a backup would change the birth year.
    createdAt: `${today}T00:00:00.000Z`,
  }
}

export function profileToRow(p: Profile): Row {
  const row: Row = {
    birth_year: Number(p.createdAt.slice(0, 4)) - p.age,
    distance_class: p.distanceClass,
    class_chosen_on: p.classChosenOn,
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
export async function loadAccount(
  db: SupabaseClient,
  userId: string,
  store: KeyValueStore | null,
): Promise<DataSource> {
  const one = async (table: string, key: string) => {
    const { data, error } = await db.from(table).select('*').eq(key, userId).maybeSingle()
    if (error) throw new Error(error.message)
    return data as Row | null
  }
  const loadRuns = async () => {
    const rows: Row[] = []
    for (;;) {
      // Always filter by account: a coach may READ trainees' runs, but these screens are "mine".
      const { data, error } = await db
        .from('run')
        .select('*')
        .eq('account_id', userId)
        .order('date', { ascending: false })
        .order('id')
        .range(rows.length, rows.length + PAGE - 1)
      if (error) throw new Error(error.message)
      rows.push(...((data ?? []) as Row[]))
      if (!data || data.length < PAGE) break
    }
    const runs = rows.map(rowToRun)
    if (runs.some((r) => r === null)) throw new Error('A saved run could not be read')
    return sortRunsNewestFirst(runs.filter((r): r is Run => r !== null))
  }
  const [account, avatar, profileRow, runs] = await Promise.all([
    one('account', 'id'),
    one('avatar', 'account_id'),
    one('runner_profile', 'account_id'),
    loadRuns(),
  ])
  // Purchases stay in the browser until the V3 ledger, separately for each account.
  const wallet = createWalletRepository(store, `${WALLET_KEY}:${userId}`)
  let seen = (account?.last_seen_level as number | null | undefined) ?? null

  return {
    kind: 'account',
    profile: profileRow ? rowsToProfile(profileRow, avatar, runs, todayIso()) : null,
    runs,
    wallet: wallet.getWallet(),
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
    saveWallet: (next) => wallet.saveWallet(next),
  }
}
