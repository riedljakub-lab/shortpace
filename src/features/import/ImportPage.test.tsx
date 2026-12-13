import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import messy from '../../../fixtures/garmin-english-messy.csv?raw'
import App from '../../App'
import type { Run } from '../../domain/types'
import { PROFILE_KEY, PROFILE_VERSION, RUNS_KEY } from '../../storage/storage'
import { SAMPLE_PROFILE, sampleRun } from '../../test/fixtures'
import { fetchAllPages } from '../../appPages'

beforeAll(fetchAllPages) // pages are fetched on first open; tests don't wait for that
function openImport(runs: Run[] = []) {
  localStorage.setItem(
    PROFILE_KEY,
    JSON.stringify({ version: PROFILE_VERSION, profile: SAMPLE_PROFILE }),
  )
  localStorage.setItem(RUNS_KEY, JSON.stringify({ version: 1, runs }))
  window.location.hash = '#/import'
  render(<App />)
}

function chooseFile(text: string, name = 'Activities.csv') {
  fireEvent.change(screen.getByLabelText('Choose a Garmin CSV export'), {
    target: { files: [new File([text], name, { type: 'text/csv' })] },
  })
}

const savedRuns = (): Run[] => JSON.parse(localStorage.getItem(RUNS_KEY) ?? '{}').runs

describe('Garmin import screen', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 21, 12))
  })
  afterEach(() => vi.useRealTimers())

  it('maps columns, previews, imports and reports what was skipped', async () => {
    // One run is already logged by hand: the import must skip it.
    openImport([sampleRun({ id: 'mine', date: '2026-11-16', distanceKm: 8, durationSec: 2640 })])
    expect(screen.getByRole('heading', { name: 'Export your activities' })).toBeInTheDocument()

    chooseFile(messy)
    expect(await screen.findByRole('heading', { name: '6 runs found' })).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument() // columns are hidden
    const skipped = screen.getByRole('list', { name: 'Skipped rows', hidden: true })
    expect(screen.getByText('7 rows skipped')).toBeInTheDocument()
    expect(skipped).toHaveTextContent('Not a run (rows 4, 6)')
    expect(skipped).toHaveTextContent('Already in your log (row 12)')

    fireEvent.click(screen.getByRole('button', { name: 'No, fix it' }))
    expect(screen.getByRole('heading', { name: 'Fix the columns' })).toHaveFocus()
    expect(screen.getByRole('combobox', { name: 'Date' })).toHaveValue('Date')
    expect(screen.getByRole('combobox', { name: 'Max heart rate (optional)' })).toHaveValue(
      'Max HR',
    )
    expect(screen.getByRole('list', { name: 'Examples for Average heart rate' })).toHaveTextContent(
      '148',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Yes, import 6 runs' }))
    expect(screen.getByRole('heading', { name: 'Imported 6 runs' })).toBeInTheDocument()
    expect(savedRuns()).toHaveLength(7)
    expect(savedRuns().filter((r) => r.source === 'garmin')).toHaveLength(6)
  })

  it('needs date, distance and time mapped before it can import', async () => {
    openImport()
    chooseFile(messy)
    fireEvent.click(await screen.findByRole('button', { name: 'No, fix it' }))
    const date = screen.getByRole('combobox', { name: 'Date' })
    fireEvent.change(date, { target: { value: '' } })
    expect(screen.getByText(/which column has: Date\./)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Yes/ })).not.toBeInTheDocument()
  })

  it('converts miles when asked', async () => {
    openImport()
    chooseFile('Date,Distance,Time\n2026-11-20,3.11,00:25:00\n')
    fireEvent.click(await screen.findByRole('button', { name: 'No, fix it' }))
    fireEvent.click(screen.getByRole('radio', { name: /^Miles/ }))
    const table = screen.getByRole('table', { name: /Runs found/ })
    expect(within(table).getByText('5.01 km')).toBeInTheDocument()
  })

  it('opens the columns by itself only when it needs help', async () => {
    openImport()
    chooseFile('When,Km,Took,Puls\n2026-11-20,8,00:45:00,150\n')
    expect(await screen.findByText(/which column has: Date, Distance, Time/)).toBeInTheDocument()
    for (const [field, column] of [
      ['Date', 'When'],
      ['Distance', 'Km'],
      ['Time', 'Took'],
    ] as const) {
      fireEvent.change(screen.getByRole('combobox', { name: field }), { target: { value: column } })
    }
    expect(screen.getByRole('heading', { name: '1 run found' })).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Date' })).toBeInTheDocument() // stays open
    fireEvent.change(screen.getByRole('combobox', { name: /^Average heart/ }), {
      target: { value: 'Puls' },
    })
    expect(screen.getByText('150 / – bpm')).toBeInTheDocument()
    expect(screen.getByText('4 Threshold')).toBeInTheDocument() // 150 of 184 at age 34
    expect(screen.getByRole('cell', { name: 'Intervals' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Yes, import 1 run' }))
    expect(savedRuns()[0]).toMatchObject({ type: 'fast', avgHeartRate: 150 })
  })

  it('says so when the file has nothing readable', async () => {
    openImport()
    chooseFile('just some text without rows')
    expect(await screen.findByText(/This file has no rows we can read/)).toBeInTheDocument()
  })
})
