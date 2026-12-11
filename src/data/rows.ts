// Database rows ↔ domain objects. Shared by the runner's and the coach's side.
import { ACCOUNTS_KEEP_HEART_RATE } from '../config/privacy'
import type { SupabaseClient } from '@supabase/supabase-js'
import { toLook } from '../config/look'
import { CATEGORY_IDS } from '../config/terrain'
import { fitnessFromRuns } from '../domain/novice'
import type { Profile, Run } from '../domain/types'
import { parseRun } from '../storage/runSchema'

export type Row = Record<string, unknown>
const PAGE = 1000 // the API returns at most 1000 rows at a time

export function runToRow(r: Run): Row {
  return {
    date: r.date,
    distance_km: r.distanceKm,
    duration_s: Math.round(r.durationSec),
    elevation_gain_m: r.elevationGainM ?? null,
    type: r.type,
    effort: r.effort,
    // Beta without health data: never sent (the database would empty it anyway).
    avg_hr:
      !ACCOUNTS_KEEP_HEART_RATE || r.avgHeartRate === undefined ? null : Math.round(r.avgHeartRate),
    max_hr:
      !ACCOUNTS_KEEP_HEART_RATE || r.maxHeartRate === undefined ? null : Math.round(r.maxHeartRate),
    notes: r.notes ?? null,
    splits: r.splitsSecPerKm?.map(Math.round) ?? null,
    focus: r.focus ?? null,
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
    focus: row.focus ?? undefined,
  })
}

export const lookFromRow = (avatar: Row) => toLook({ runner: avatar.runner })

export function rowsToProfile(p: Row, avatar: Row | null, runs: Run[], today: string): Profile {
  const derived = fitnessFromRuns(runs, today)
  return {
    look: lookFromRow(avatar ?? {}),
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

type Page = PromiseLike<{ data: unknown; error: { message: string } | null }>

/** Every row of a question, page by page. The question needs a fixed order. */
export async function readPages(ask: (from: number, to: number) => Page): Promise<Row[]> {
  const rows: Row[] = []
  for (;;) {
    const { data, error } = await ask(rows.length, rows.length + PAGE - 1)
    if (error) throw new Error(error.message)
    const page = (data ?? []) as Row[]
    rows.push(...page)
    if (page.length < PAGE) return rows
  }
}

/** Every row of one account. Always filtered: a coach may READ more than their own. */
export function readAll(
  db: SupabaseClient,
  table: string,
  sortBy: string,
  accountId: string,
): Promise<Row[]> {
  return readPages((from, to) =>
    db
      .from(table)
      .select('*')
      .eq('account_id', accountId)
      .order(sortBy, { ascending: false })
      .order('id')
      .range(from, to),
  )
}
