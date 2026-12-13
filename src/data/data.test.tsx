import type { SupabaseClient } from '@supabase/supabase-js'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../auth/authContext'
import { useProfile } from '../profile/profileContext'
import { useRuns } from '../runs/runsContext'
import { useWallet } from '../wallet/walletContext'
import { SAMPLE_PROFILE, sampleRun } from '../test/fixtures'
import { changedColumns, loadAccount, profileToRow } from './accountSource'
import { rowsToProfile, rowToRun, runToRow } from './rows'
import { DataGate } from './DataGate'

/** No live connection in tests. */
const channel = { on: () => channel, subscribe: () => channel }
const noLive = { channel: () => channel, removeChannel: () => undefined }

type Row = Record<string, unknown>
type Reply = { data: unknown; error: { message: string } | null }

const profileRow = (id: string, over: Row = {}): Row => ({
  account_id: id,
  sex: 'men',
  birth_year: 1990,
  distance_class: '10k',
  run_days: ['tue', 'sat'],
  long_run_day: 'sat',
  baseline: { kind: 'unknown' },
  longest_run_km: 8,
  can_run_30_min: null,
  ran_regularly_3_months: null,
  goal_pace_s: 300,
  class_chosen_on: '2025-03-01',
  ...over,
})
const runRow = (n: number, account: string, over: Row = {}): Row => ({
  id: `${account}-${n}`,
  account_id: account,
  ...runToRow(sampleRun({ distanceKm: 5 })),
  ...over,
})

/** A pretend database: filters by account like the real queries, 1000 rows at most. */
function fakeDb(tables: Record<string, Row[]>) {
  const state = {
    fail: false,
    hold: null as Promise<void> | null,
    writes: [] as unknown[],
    asked: [] as string[],
  }
  const query = (table: string) => {
    state.asked.push(table)
    let rows = tables[table] ?? []
    let single = false
    let write: Row | null = null
    let removing = false
    const reply = async (): Promise<Reply> => {
      if (state.hold) await state.hold
      if (state.fail) return { data: null, error: { message: 'down' } }
      if (write || removing) state.writes.push({ table, write, removing })
      return { data: single ? (rows[0] ?? null) : rows.slice(0, 1000), error: null }
    }
    const q = {
      select: () => q,
      order: () => q,
      gte: () => q,
      eq: (col: string, v: string) => ((rows = rows.filter((r) => r[col] === v)), q),
      range: (a: number, b: number) => ((rows = rows.slice(a, b + 1)), q),
      maybeSingle: () => ((single = true), q),
      update: (w: Row) => ((write = w), q),
      upsert: (w: unknown) => ((write = { rows: w }), q),
      delete: () => ((removing = true), q),
      then: (ok: (r: Reply) => unknown, no?: (e: unknown) => unknown) => reply().then(ok, no),
    }
    return q
  }
  const rpc = vi.fn(
    async (name: string) => (void name, { error: state.fail ? { message: 'down' } : null }),
  )
  return { state, rpc, client: { from: query, rpc, ...noLive } as unknown as SupabaseClient }
}

function twoPeople() {
  return fakeDb({
    account: [{ id: 'a' }, { id: 'b' }],
    avatar: [],
    runner_profile: [profileRow('a', { goal_pace_s: 301 }), profileRow('b', { goal_pace_s: 302 })],
    run: [runRow(1, 'a', { distance_km: 11 }), runRow(2, 'b', { distance_km: 22 })],
  })
}

const auth = (userId: string | null, over: Partial<AuthContextValue> = {}): AuthContextValue => ({
  status: userId ? 'in' : 'out',
  userId,
  account: userId ? { id: userId, nickname: userId, realName: userId, isCoach: false } : null,
  retry: () => undefined,
  logIn: async () => null,
  logOut: async () => null,
  deleteAccount: async () => null,
  createAccount: async () => ({ error: null }),
  signUp: async () => ({ error: null, needsConfirmation: false }),
  resendConfirmation: async () => null,
  sendReset: async () => null,
  recovering: false,
  setNewPassword: async () => null,
  leaveOnboarding: () => undefined,
  nicknameFree: async () => true,
  ...over,
})
function Screen() {
  const { profile } = useProfile()
  const { runs, addRuns, deleteRun } = useRuns()
  return (
    <>
      <p>goal {profile?.goalPaceSecPerKm ?? 'none'}</p>
      <p>km {runs.map((r) => r.distanceKm).join(',') || 'none'}</p>
      <input aria-label="draft" />
      <button onClick={() => void addRuns([sampleRun({ id: 'new', distanceKm: 33 })])}>add</button>
      <button onClick={() => void deleteRun('a-1')}>delete</button>
    </>
  )
}
const ui = (value: AuthContextValue, client: SupabaseClient) => (
  <AuthContext value={value}>
    <DataGate client={client}>
      <Screen />
    </DataGate>
  </AuthContext>
)
const click = (name: string) => act(async () => fireEvent.click(screen.getByText(name)))

beforeEach(() => localStorage.clear())

describe('whose data is on screen', () => {
  it('shows only your own runs, even when the database lets you read more', async () => {
    render(ui(auth('a'), twoPeople().client)) // a coach may read trainees' rows
    expect(screen.getByRole('status')).toHaveTextContent('Getting your data ready')
    expect(await screen.findByText('km 11')).toBeInTheDocument()
  })

  it('switching accounts clears the old person at once, with their half-typed form', async () => {
    const db = twoPeople()
    const { rerender } = render(ui(auth('a'), db.client))
    fireEvent.change(await screen.findByLabelText('draft'), { target: { value: 'private note' } })
    rerender(ui(auth('b'), db.client))
    expect(screen.queryByText('km 11')).not.toBeInTheDocument()
    expect(await screen.findByText('km 22')).toBeInTheDocument()
    expect(screen.getByText('goal 302')).toBeInTheDocument()
    expect(screen.getByLabelText('draft')).toHaveValue('')
  })

  it('ignores a late answer for the previous person', async () => {
    const slow = twoPeople()
    let release = () => {}
    slow.state.hold = new Promise((r) => (release = r))
    const { rerender } = render(ui(auth('a'), slow.client))
    await act(async () => undefined) // let the requests really start before we go on
    slow.state.hold = null
    rerender(ui(auth('b'), slow.client))
    await screen.findByText('km 22')
    await act(async () => release())
    expect(screen.getByText('km 22')).toBeInTheDocument()
  })

  it('a save that finishes after switching does not reach the next person', async () => {
    const db = twoPeople()
    const { rerender } = render(ui(auth('a'), db.client))
    await screen.findByText('km 11')
    let release = () => {}
    db.state.hold = new Promise((r) => (release = r))
    await click('add')
    db.state.hold = null
    rerender(ui(auth('b'), db.client))
    await screen.findByText('km 22')
    await act(async () => release())
    expect(screen.getByText('km 22')).toBeInTheDocument()
  })

  it('logging out shows this browser’s data, and account data never lands there', async () => {
    const db = twoPeople()
    const { rerender } = render(ui(auth('a'), db.client))
    await screen.findByText('km 11')
    await click('add')
    rerender(ui(auth(null), db.client))
    expect(screen.getByText('km none')).toBeInTheDocument()
    expect(localStorage.getItem('shortpace:runs')).toBeNull()
  })

  it('a login without an account starts empty, ready for onboarding', async () => {
    render(ui(auth('c', { account: null }), twoPeople().client))
    expect(await screen.findByText('goal none')).toBeInTheDocument()
    expect(screen.getByText('km none')).toBeInTheDocument()
  })
})

describe('when the server fails', () => {
  it('explains, and loads after trying again', async () => {
    const db = twoPeople()
    db.state.fail = true
    render(ui(auth('a'), db.client))
    expect(await screen.findByRole('alert')).toHaveTextContent('Nothing is lost')
    db.state.fail = false
    await click('Try again')
    expect(await screen.findByText('km 11')).toBeInTheDocument()
  })

  it('never shows a run as added or deleted unless it was saved', async () => {
    const db = twoPeople()
    render(ui(auth('a'), db.client))
    await screen.findByText('km 11')
    db.state.fail = true
    await click('add')
    await click('delete')
    expect(screen.getByText('km 11')).toBeInTheDocument()
    db.state.fail = false
    await click('delete')
    await waitFor(() => expect(screen.getByText('km none')).toBeInTheDocument())
  })

  it('an unreadable saved run is an error, not a silently missing run', async () => {
    const db = fakeDb({ runner_profile: [profileRow('a')], run: [runRow(1, 'a', { type: '??' })] })
    await expect(loadAccount(db.client, 'a')).rejects.toThrow('could not be read')
  })
})

describe('account data', () => {
  it('loads more than 1000 runs', async () => {
    const run = Array.from({ length: 2005 }, (_, i) => runRow(i, 'a'))
    const db = fakeDb({ runner_profile: [profileRow('a')], run })
    expect((await loadAccount(db.client, 'a')).runs).toHaveLength(2005)
  })

  it('keeps unknown climbing apart from flat', () => {
    expect(rowToRun(runRow(1, 'a', { elevation_gain_m: null }))?.elevationGainM).toBeUndefined()
    expect(rowToRun(runRow(1, 'a', { elevation_gain_m: 0 }))?.elevationGainM).toBe(0)
    expect(runToRow(sampleRun()).elevation_gain_m).toBeNull()
  })

  it('reads beats from old rows, and never sends any', () => {
    expect(rowToRun(runRow(1, 'a', { avg_hr: 150, max_hr: 180 }))?.maxHeartRate).toBe(180)
    expect(rowToRun(runRow(1, 'a', { max_hr: null }))).not.toHaveProperty('maxHeartRate')
    // Beta without health data: reading still works, but nothing is sent.
    expect(runToRow(sampleRun({ avgHeartRate: 150, maxHeartRate: 180 })).max_hr).toBeNull()
    expect(runToRow(sampleRun({ avgHeartRate: 150, maxHeartRate: 180 })).avg_hr).toBeNull()
    expect(runToRow(sampleRun()).max_hr).toBeNull()
  })

  it('saves only what changed, so worked-out answers are never stored as real ones', () => {
    const before = rowsToProfile(profileRow('a'), null, [], '2026-11-30')
    expect(changedColumns({ ...before, goalPaceSecPerKm: 290 }, before)).toEqual({
      goal_pace_s: 290,
    })
  })

  it('a backup keeps the birth year, even years after choosing a distance', () => {
    const p = rowsToProfile(profileRow('a'), null, [], '2026-11-30')
    expect(p.age).toBe(36)
    expect(profileToRow(p).birth_year).toBe(1990)
  })

  it('a backup without a race category keeps the account’s', () => {
    expect(profileToRow({ ...SAMPLE_PROFILE, sex: 'unspecified' })).not.toHaveProperty('sex')
  })

  it('imports a backup in one call', async () => {
    const db = twoPeople()
    const a = await loadAccount(db.client, 'a')
    expect(await a.replaceAll(null, [sampleRun()])).toBe(true)
    expect(db.rpc.mock.calls.filter(([name]) => name === 'replace_my_data')).toHaveLength(1)
    db.state.fail = true
    expect(await a.replaceAll(null, [])).toBe(false)
  })

  it('saves missing weeks first, then pays rewards', async () => {
    const db = twoPeople()
    await loadAccount(db.client, 'a')
    expect(db.rpc.mock.calls.map(([name]) => name)).toEqual(['save_plan_weeks', 'settle_rewards'])
  })

  it('asks for everything at once, not one thing after another', async () => {
    const db = twoPeople()
    let release = () => {}
    db.state.hold = new Promise((r) => (release = r))
    const loading = loadAccount(db.client, 'a')
    expect([...db.state.asked].sort()).toEqual([
      'account',
      'avatar',
      'badge',
      'ledger_entry',
      'plan_week',
      'plan_week',
      'run',
      'runner_profile',
    ])
    release()
    await loading
  })
})

describe('rewards when the app opens', () => {
  const paid = (account_id: string, n: number): Row => ({
    id: `pay-${n}`,
    account_id,
    kind: 'run',
    xp: 10,
    coins: 5,
    earned_on: '2026-11-01',
  })
  /** The server pays one more run, but only when told to finish. */
  function slowPay(lastSeen: number | null) {
    const ledger_entry = [paid('a', 1)]
    const db = fakeDb({
      account: [{ id: 'a', last_seen_level: lastSeen }],
      runner_profile: [profileRow('a')],
      run: [],
      ledger_entry,
    })
    let finish = () => {}
    const done = new Promise<void>((r) => (finish = r))
    db.rpc.mockImplementation(async (name: string) => {
      if (name === 'settle_rewards') {
        await done
        ledger_entry.push(paid('a', 2))
      }
      return { error: null }
    })
    return { db, finish }
  }

  it('a returning person sees what was paid at once, the new pay follows', async () => {
    const { db, finish } = slowPay(1)
    const source = await loadAccount(db.client, 'a')
    expect(source.events).toHaveLength(1)
    finish()
    expect((await source.settled)?.events).toHaveLength(2)
  })

  it('a first visit waits for it, so nothing "levels up" a moment later', async () => {
    const { db, finish } = slowPay(null)
    const loading = loadAccount(db.client, 'a')
    finish()
    const source = await loading
    expect(source.events).toHaveLength(2)
    expect(source.settled).toBeUndefined()
  })

  it('the late pay reaches the screen', async () => {
    const { db, finish } = slowPay(1)
    function Paid() {
      return <p>paid {useWallet().events?.length}</p>
    }
    render(
      <AuthContext value={auth('a')}>
        <DataGate client={db.client}>
          <Paid />
        </DataGate>
      </AuthContext>,
    )
    expect(await screen.findByText('paid 1')).toBeInTheDocument()
    await act(async () => finish())
    expect(await screen.findByText('paid 2')).toBeInTheDocument()
  })
})
