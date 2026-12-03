import { describe, expect, it } from 'vitest'
import { RUNNERS } from '../config/runners'
import { CLASS_SWITCH_COST, EARNINGS as E } from '../config/economy'
import { CLASS_LOCK_DAYS } from '../config/profileRules'
import { addDays } from '../domain/dates'
import { SAMPLE_PROFILE, sampleRun } from '../test/fixtures'
import { missingWeeks, rowsToEvents, rowsToWallet, rowsToWeek, weekToRow } from './ledger'

const files = import.meta.glob<string>('/supabase/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const sql = Object.keys(files)
  .sort()
  .map((f) => files[f])
  .join('\n')

describe('the database pays what the config says', () => {
  it('rewards', () => {
    const { xp, coins } = E
    expect(sql).toContain(
      `'run', ${xp.perRun} + round(r.distance_km * ${xp.perKm})::integer, ${coins.perRun},`,
    )
    expect(sql).toContain(`'rest-day', ${xp.perRestDay}, ${coins.perRestDay},`)
    expect(sql).toContain(
      `'week-complete', ${xp.weekComplete}, ${coins.weekComplete} + least(${coins.maxStreakBonus}, (streak - 1) * ${coins.streakBonusPerWeek})`,
    )
  })
  it('prices and the lock', () => {
    for (const r of RUNNERS) expect(sql).toContain(`('${r.id}', ${r.price})`)
    expect(sql).toContain(`private.balance(me) < ${CLASS_SWITCH_COST} `)
    expect(sql).toContain(`'class-switch', -${CLASS_SWITCH_COST},`)
    expect(sql).toContain(`today - p.class_chosen_on < ${CLASS_LOCK_DAYS} `)
  })
})

describe('stored weeks', () => {
  const profile = { ...SAMPLE_PROFILE, classChosenOn: '2026-11-11' } // a Wednesday

  it('fills every missing week from the start until this one, and no other', () => {
    const weeks = missingWeeks(profile, [], new Set(['2026-11-16']), '2026-11-29')
    expect(weeks.map((w) => w.startDate)).toEqual(['2026-11-09', '2026-11-23'])
  })
  it('a past week is planned without knowing later runs', () => {
    const later = [sampleRun({ date: '2026-11-20', distanceKm: 12 })]
    const plan = (runs: typeof later) =>
      missingWeeks(profile, runs, new Set(), '2026-11-29').slice(0, 2)
    expect(plan(later)).toEqual(plan([]))
  })
  it('a week survives the trip to the database and back', () => {
    const [week] = missingWeeks(profile, [], new Set(), '2026-11-11')
    if (!week) throw new Error('no week')
    const rows = weekToRow(week).sessions as Record<string, unknown>[]
    const back = rowsToWeek('2026-11-09', rows, profile)
    const plain = week.days.map((d) => {
      const session = { ...d.session }
      delete session.qualityKind // only used while generating
      return { ...d, session }
    })
    expect(back).toEqual({ ...week, days: plain })
  })
  it('a removed session is a free day', () => {
    const days = rowsToWeek('2026-11-09', [], profile).days
    expect(days.map((d) => d.date)).toEqual(
      [0, 1, 2, 3, 4, 5, 6].map((i) => addDays('2026-11-09', i)),
    )
    expect(days[0]?.session.title).toBe('Free day')
  })
})

describe('ledger rows', () => {
  const rows = [
    { id: '1', kind: 'run', xp: 26, coins: 5, earned_on: '2026-11-12', item: null },
    { id: '2', kind: 'runner', xp: 0, coins: -150, earned_on: '2026-11-13', item: 'retro' },
    { id: '4', kind: 'shorts', xp: 0, coins: -40, earned_on: '2026-11-13', item: 'cobalt' },
    { id: '5', kind: 'payback', xp: 0, coins: 40, earned_on: '2026-12-14', item: 'shorts' },
    {
      id: '3',
      kind: 'class-switch',
      xp: 0,
      coins: -100,
      earned_on: '2026-11-14',
      item: '10k>half',
    },
  ]
  it('splits earnings from spending', () => {
    expect(rowsToEvents(rows)).toMatchObject([{ xp: 26, coins: 5 }])
    // Old shorts and their payback cancel out, so both stay out of the wallet.
    expect(rowsToWallet(rows)).toEqual({
      purchases: [
        { id: '2', date: '2026-11-13', cost: 150, kind: 'runner', itemId: 'retro' },
        { id: '3', date: '2026-11-14', cost: 100, kind: 'class-switch', from: '10k', to: 'half' },
      ],
    })
  })
})
