import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { EMPTY_WALLET } from '../domain/wallet'
import { LogPage } from '../features/log/LogPage'
import { PlanPage } from '../features/plan/PlanPage'
import { ShopPage } from '../features/shop/ShopPage'
import { HomePage } from '../pages/HomePage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { ProfileProvider } from '../profile/ProfileProvider'
import { RunsProvider } from '../runs/RunsProvider'
import { SAMPLE_PROFILE, sampleRun } from '../test/fixtures'
import { WalletProvider } from '../wallet/WalletProvider'
import { useWallet } from '../wallet/walletContext'
import { DataContext } from './dataContext'
import type { Run } from '../domain/types'
import type { EarningEvent } from '../domain/economy'
import { addDays, mondayOf, todayIso } from '../domain/dates'
import type { Bank, DataSource } from './dataSource'
import { rowsToWeek } from './ledger'

/** This week's days, Monday first: the days that were are listed under the ones to come. */
const weekDays = () =>
  ['Earlier this week', /sessions$/].flatMap((name) => {
    const list = screen.queryByRole('list', { name })
    return list ? within(list).getAllByRole('listitem') : []
  })

type Page = 'log' | 'settings' | 'shop' | 'plan' | 'home'
const PAGES = {
  log: LogPage,
  settings: SettingsPage,
  shop: ShopPage,
  plan: PlanPage,
  home: HomePage,
}

function show(page: Page, over: Partial<DataSource>) {
  const reload = vi.fn()
  const Screen = PAGES[page]
  const source: DataSource = {
    kind: 'account',
    profile: SAMPLE_PROFILE,
    runs: [],
    wallet: EMPTY_WALLET,
    weeks: [],
    coach: null,
    invites: null,
    chat: null,
    events: [],
    bank: null,
    lastSeenLevel: () => 1,
    setLastSeenLevel: () => undefined,
    saveProfile: async () => true,
    deleteProfile: () => undefined,
    addRuns: async () => true,
    deleteRun: async () => true,
    replaceAll: async () => true,
    saveWallet: vi.fn(() => true),
    badges: [],
    keepBadges: () => undefined,
    clearKept: () => undefined,
    ...over,
  }
  render(
    <DataContext value={{ source, reload }}>
      <ProfileProvider>
        <RunsProvider>
          <WalletProvider>
            <MemoryRouter>
              <Screen />
            </MemoryRouter>
          </WalletProvider>
        </RunsProvider>
      </ProfileProvider>
    </DataContext>,
  )
  return { source, reload }
}
const type = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('log a run into an account', () => {
  it('keeps the form when saving fails, and a retry cannot create a second run', async () => {
    let finish: (ok: boolean) => void = () => undefined
    const addRuns = vi.fn(
      (runs: unknown[]) => (void runs, new Promise<boolean>((r) => (finish = r))),
    )
    show('log', { addRuns })
    type(/^Other day/, '2026-11-20')
    type('Distance (km)', '8')
    type(/^Time/, '47:00')
    fireEvent.click(screen.getByRole('radio', { name: /^Effort 3 of 5/ }))
    const form = screen.getByRole('button', { name: 'Save run' }).closest('form') as HTMLFormElement
    fireEvent.submit(form)
    fireEvent.submit(form) // impatient second press
    expect(addRuns).toHaveBeenCalledTimes(1)
    await act(async () => finish(false))
    expect(screen.getByText(/couldn’t save this run/)).toBeInTheDocument()
    expect(screen.getByLabelText('Distance (km)')).toHaveValue('8')
    fireEvent.submit(form)
    await act(async () => finish(true))
    const ids = addRuns.mock.calls.map(([runs]) => (runs[0] as { id: string }).id)
    expect(ids[0]).toBe(ids[1])
    expect(screen.getByLabelText('Distance (km)')).toHaveValue('')
  })
})

describe('backup import into an account', () => {
  const pick = async (age = 30, runs = [sampleRun()]) => {
    const backup = {
      app: 'shortpace',
      backupVersion: 1,
      exportedAt: '2026-11-01T00:00:00.000Z',
      profile: { ...SAMPLE_PROFILE, age },
      runs,
    }
    const file = new File([JSON.stringify(backup)], 'b.json', { type: 'application/json' })
    file.text = async () => JSON.stringify(backup)
    fireEvent.change(screen.getByLabelText('Choose a ShortPace backup file'), {
      target: { files: [file] },
    })
    const replace = await screen.findByText('Replace my data')
    await act(async () => fireEvent.click(replace))
  }

  it('a failed import changes nothing, purchases included', async () => {
    const { source, reload } = show('settings', { replaceAll: async () => false })
    await pick()
    expect(screen.getByText(/Nothing in your account was changed/)).toBeInTheDocument()
    expect(source.saveWallet).not.toHaveBeenCalled()
    expect(reload).not.toHaveBeenCalled()
  })

  it('reloads the account after a good import', async () => {
    const { reload } = show('settings', {})
    await pick()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('leaves heart rate out, and says so', async () => {
    const replaceAll = vi.fn(async (...args: [unknown, Run[]]) => (void args, true))
    show('settings', { replaceAll })
    await pick(30, [
      sampleRun({ id: 'a', avgHeartRate: 150, maxHeartRate: 180 }),
      sampleRun({ id: 'b' }),
    ])
    const sent = replaceAll.mock.calls[0]?.[1] ?? []
    expect(sent).toHaveLength(2)
    expect(sent.some((r) => r.avgHeartRate !== undefined || r.maxHeartRate !== undefined)).toBe(
      false,
    )
  })

  it('refuses a profile under 18', async () => {
    const replaceAll = vi.fn(async () => true)
    show('settings', { replaceAll })
    await pick(16)
    expect(screen.getByText(/under 18/)).toBeInTheDocument()
    expect(replaceAll).not.toHaveBeenCalled()
  })
})

describe('heart rate follows the mode', () => {
  const run = sampleRun({ id: 'h', avgHeartRate: 150, maxHeartRate: 180 })
  it('is asked for and shown in the browser', () => {
    show('log', { kind: 'browser', runs: [run] })
    expect(screen.getByLabelText('Average heart rate (bpm)')).toBeInTheDocument()
    expect(screen.getByLabelText('Highest heart rate (bpm)')).toBeInTheDocument()
    expect(screen.getByText(/150 bpm/)).toBeInTheDocument()
  })

  it('is neither asked for nor shown in an account', () => {
    show('log', { kind: 'account', runs: [run] })
    expect(screen.queryByLabelText(/heart rate/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/bpm/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Intensity/)).not.toBeInTheDocument()
  })
})

describe('Settings: download all my data', () => {
  const clickDownload = async () =>
    act(async () => fireEvent.click(screen.getByRole('button', { name: 'Download all my data' })))

  it('gives the file the server returned, and says so', async () => {
    const blobs: Blob[] = []
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => (blobs.push(b as Blob), 'blob:x'))
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const exportAll = vi.fn(async () => ({ account: { nickname: 'sam' }, runs: [] }))
    show('settings', { bank: bank({ exportAll }) })
    await clickDownload()
    expect(exportAll).toHaveBeenCalledTimes(1)
    expect(JSON.parse((await blobs[0]?.text()) ?? 'null')).toEqual({
      account: { nickname: 'sam' },
      runs: [],
    })
    expect(screen.getByText(/Everything we hold about you was downloaded/)).toBeInTheDocument()
    vi.restoreAllMocks()
  })

  it('says so when it could not get the data, and downloads nothing', async () => {
    const create = vi.spyOn(URL, 'createObjectURL')
    show('settings', { bank: bank({ exportAll: async () => null }) })
    await clickDownload()
    expect(screen.getByText(/couldn’t get your data/)).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('is not offered in the browser, where nothing is held by us', () => {
    show('settings', { kind: 'browser' })
    expect(screen.queryByRole('button', { name: 'Download all my data' })).not.toBeInTheDocument()
  })
})

const paid = (coins: number): EarningEvent[] => [
  { date: '2026-11-01', kind: 'run', xp: 10, coins, label: 'run' },
]
const bank = (over: Partial<Bank>): Bank => ({
  settle: async () => null,
  buyRunner: async () => true,
  wearRunner: async () => true,
  switchDistance: async () => true,
  exportAll: async () => ({}),
  loadWeeks: async () => null,
  updateProfile: async () => 'saved',
  ...over,
})

describe('reward panel in an account', () => {
  const today = todayIso()
  const paidToday: EarningEvent[] = [{ date: today, kind: 'run', xp: 20, coins: 5, label: 'run' }]
  const logFive = async () => {
    type(/^Other day/, today)
    type('Distance (km)', '5')
    type(/^Time/, '30:00')
    fireEvent.click(screen.getByRole('radio', { name: /^Effort 2 of 5/ }))
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save run' })))
  }
  const panel = () => screen.queryByRole('region', { name: 'What this earned' })

  it('waits until the server has paid, then shows what it paid', async () => {
    let pay: (v: { events: EarningEvent[]; wallet: typeof EMPTY_WALLET }) => void = () => undefined
    const settle = vi.fn(
      () => new Promise<{ events: EarningEvent[]; wallet: typeof EMPTY_WALLET }>((r) => (pay = r)),
    )
    show('log', {
      profile: { ...SAMPLE_PROFILE, classChosenOn: addDays(today, -14) },
      bank: bank({ settle }),
    })
    await logFive()
    expect(panel()).not.toBeInTheDocument()
    await act(async () => pay({ events: paidToday, wallet: EMPTY_WALLET }))
    expect(panel()).toHaveTextContent('+20 XP · +5 coins')
  })

  it('keeps only badges that are not kept yet', async () => {
    const keepBadges = vi.fn()
    show('log', {
      profile: { ...SAMPLE_PROFILE, classChosenOn: addDays(today, -14) },
      badges: ['first-run'],
      keepBadges,
      bank: bank({ settle: async () => ({ events: paidToday, wallet: EMPTY_WALLET }) }),
    })
    await logFive()
    expect(keepBadges.mock.calls).toEqual([[['run-5k']]])
  })

  it('shows no reward when paying fails', async () => {
    show('log', {
      profile: { ...SAMPLE_PROFILE, classChosenOn: addDays(today, -14) },
      bank: bank({ settle: async () => null }),
    })
    await logFive()
    expect(screen.getByRole('status')).toHaveTextContent('Saved: 5 km')
    expect(panel()).not.toBeInTheDocument()
  })
})

describe('rewards in an account', () => {
  it('shows what the ledger paid, not what the runs would calculate to', () => {
    show('shop', { events: paid(77), runs: [sampleRun(), sampleRun({ id: 'b' })] })
    expect(screen.getByText('77 coins')).toBeInTheDocument()
  })

  it('a new run is paid by the server', async () => {
    const settle = vi.fn(async () => ({ events: paid(5), wallet: EMPTY_WALLET }))
    show('log', { bank: bank({ settle }) })
    type(/^Other day/, '2026-11-20')
    type('Distance (km)', '8')
    type(/^Time/, '47:00')
    fireEvent.click(screen.getByRole('radio', { name: /^Effort 3 of 5/ }))
    expect(settle).not.toHaveBeenCalled()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Save run' })))
    expect(settle).toHaveBeenCalledTimes(1)
  })

  it('a purchase shows the ledger’s new balance, and two presses buy once', async () => {
    const after = {
      events: paid(200),
      wallet: {
        purchases: [
          {
            id: '1',
            date: '2026-11-02',
            kind: 'runner' as const,
            itemId: 'retro' as const,
            cost: 150,
          },
        ],
      },
    }
    const buyRunner = vi.fn(async () => true)
    const { source } = show('shop', {
      events: paid(200),
      bank: bank({ buyRunner, settle: async () => after }),
    })
    const buy = screen.getByRole('button', { name: /Unlock the Retro 80s/ })
    await act(async () => {
      fireEvent.click(buy)
      fireEvent.click(buy)
    })
    expect(buyRunner).toHaveBeenCalledTimes(1)
    expect(screen.getByText('50 coins')).toBeInTheDocument()
    expect(screen.getByText('Running as this')).toBeInTheDocument()
    expect(source.saveWallet).not.toHaveBeenCalled()
  })

  it('a refused purchase changes nothing', async () => {
    show('shop', { events: paid(200), bank: bank({ buyRunner: async () => false }) })
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: /Unlock the Retro 80s/ })),
    )
    expect(screen.getByText(/didn’t go through/)).toBeInTheDocument()
    expect(screen.getByText('200 coins')).toBeInTheDocument()
  })

  it('a refused distance switch keeps the distance', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const profile = { ...SAMPLE_PROFILE, classChosenOn: '2026-01-01' }
    const switchDistance = vi.fn(async () => false)
    const { source } = show('shop', { profile, events: paid(500), bank: bank({ switchDistance }) })
    type('New distance', 'half')
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /Switch for/ })))
    expect(switchDistance).toHaveBeenCalledWith('half')
    expect(screen.getByText(/The switch didn’t go through/)).toBeInTheDocument()
    expect(source.saveWallet).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })
})

describe('stored plan', () => {
  const monday = mondayOf(todayIso())
  const week = rowsToWeek(
    monday,
    Array.from({ length: 7 }, (_, i) => ({
      date: addDays(monday, i),
      kind: 'easy',
      title: 'Coach special',
      detail: 'd',
      target_km: null,
      target_min: 25,
    })),
    SAMPLE_PROFILE,
  )

  it('this week comes from the database; later weeks are previews', () => {
    show('plan', { weeks: [week] })
    expect(weekDays().filter((d) => d.textContent?.includes('Coach special'))).toHaveLength(7)
    fireEvent.click(screen.getByRole('button', { name: 'Next week' }))
    expect(screen.queryByText('Coach special')).not.toBeInTheDocument()
    expect(screen.getByText(/preview/)).toBeInTheDocument()
  })

  it('Home shows the stored session too', () => {
    show('home', { weeks: [week] })
    expect(screen.getByText(/Coach special/)).toBeInTheDocument()
  })
})

describe('deleting all data in this browser', () => {
  it('forgets the kept badges and the celebrated level, in the browser and on screen', () => {
    const clearKept = vi.fn()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    show('settings', { kind: 'browser', badges: ['first-run', 'run-5k'], clearKept })
    fireEvent.click(screen.getByRole('button', { name: 'Delete all data' }))
    expect(clearKept).toHaveBeenCalledTimes(1)
  })

  it('an account never forgets its badges this way', () => {
    const clearKept = vi.fn()
    show('settings', { badges: ['first-run'], clearKept })
    expect(screen.queryByRole('button', { name: 'Delete all data' })).not.toBeInTheDocument()
    expect(clearKept).not.toHaveBeenCalled()
  })
})

describe('the wallet forgets kept badges', () => {
  it('forgetKept empties what is kept in memory and asks the source to clear it', () => {
    function Probe() {
      const { keptBadges, forgetKept } = useWallet()
      return (
        <>
          <p>kept: {[...keptBadges].join(',') || 'none'}</p>
          <button onClick={forgetKept}>forget</button>
        </>
      )
    }
    const clearKept = vi.fn()
    const source = {
      kind: 'browser',
      profile: SAMPLE_PROFILE,
      runs: [],
      wallet: EMPTY_WALLET,
      events: null,
      badges: ['first-run', 'run-5k'],
      clearKept,
    } as unknown as DataSource
    render(
      <DataContext value={{ source, reload: vi.fn() }}>
        <ProfileProvider>
          <RunsProvider>
            <WalletProvider>
              <Probe />
            </WalletProvider>
          </RunsProvider>
        </ProfileProvider>
      </DataContext>,
    )
    expect(screen.getByText('kept: first-run,run-5k')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'forget' }))
    expect(screen.getByText('kept: none')).toBeInTheDocument()
    expect(clearKept).toHaveBeenCalledTimes(1)
  })
})
