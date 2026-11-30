import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { EMPTY_WALLET } from '../domain/wallet'
import { LogPage } from '../features/log/LogPage'
import { SettingsPage } from '../features/settings/SettingsPage'
import { ProfileProvider } from '../profile/ProfileProvider'
import { RunsProvider } from '../runs/RunsProvider'
import { SAMPLE_PROFILE, sampleRun } from '../test/fixtures'
import { WalletProvider } from '../wallet/WalletProvider'
import { DataContext } from './dataContext'
import type { DataSource } from './dataSource'

function show(page: 'log' | 'settings', over: Partial<DataSource>) {
  const reload = vi.fn()
  const source: DataSource = {
    kind: 'account',
    profile: SAMPLE_PROFILE,
    runs: [],
    wallet: EMPTY_WALLET,
    lastSeenLevel: () => 1,
    setLastSeenLevel: () => undefined,
    saveProfile: async () => true,
    deleteProfile: () => undefined,
    addRuns: async () => true,
    deleteRun: async () => true,
    replaceAll: async () => true,
    saveWallet: vi.fn(() => true),
    ...over,
  }
  render(
    <DataContext value={{ source, reload }}>
      <ProfileProvider>
        <RunsProvider>
          <WalletProvider>
            <MemoryRouter>{page === 'log' ? <LogPage /> : <SettingsPage />}</MemoryRouter>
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
    type('Date', '2026-11-20')
    type('Distance (km)', '8')
    type(/^Time/, '47:00')
    fireEvent.click(screen.getByRole('radio', { name: 'Effort 6 of 10' }))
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
  const pick = async (age = 30) => {
    const backup = {
      app: 'shortpace',
      backupVersion: 1,
      exportedAt: '2026-11-01T00:00:00.000Z',
      profile: { ...SAMPLE_PROFILE, age },
      runs: [sampleRun()],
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

  it('refuses a profile under 18', async () => {
    const replaceAll = vi.fn(async () => true)
    show('settings', { replaceAll })
    await pick(16)
    expect(screen.getByText(/under 18/)).toBeInTheDocument()
    expect(replaceAll).not.toHaveBeenCalled()
  })
})
