import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
// Load the lazily-loaded page up front, so its first render doesn't race the test's timeout.
import './DashboardPage'
import { addDays } from '../../domain/dates'
import type { Profile, Run } from '../../domain/types'
import { PROFILE_KEY, PROFILE_VERSION, RUNS_KEY } from '../../storage/storage'
import { SAMPLE_PROFILE, sampleRun } from '../../test/fixtures'
import { FAMILY_LINES } from '../../config/familyVoice'

// Goal 5:15/km (315 s), women's 10K, started 7 Sep.
const profile: Profile = { ...SAMPLE_PROFILE, classChosenOn: '2026-09-07' }

function openDashboard(runs: Run[], hash = '#/dashboard') {
  localStorage.setItem(PROFILE_KEY, JSON.stringify({ version: PROFILE_VERSION, profile }))
  localStorage.setItem(RUNS_KEY, JSON.stringify({ version: 1, runs }))
  window.location.hash = hash
  render(<App />)
}

/** `count` easy 8 km runs every other day ending on `last`, at `pace` s/km. */
const series = (last: string, count: number, pace: number, over: Partial<Run> = {}) =>
  Array.from({ length: count }, (_, i) => {
    const date = addDays(last, -2 * (count - 1 - i))
    return sampleRun({ id: `${date}-${pace}`, date, distanceKm: 8, durationSec: 8 * pace, ...over })
  })

describe('Dashboard', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 1, 12)) // Sun 1 Nov 2026
  })
  afterEach(() => vi.useRealTimers())

  it('asks for a couple of runs before showing charts', async () => {
    openDashboard([sampleRun({ date: '2026-10-30' })])
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument()
    expect(screen.getByText(/Log at least 2 runs to see your charts/)).toBeInTheDocument()
  })

  it('shows level, ghost, gap and every chart, each with a table view', async () => {
    openDashboard(series('2026-11-01', 12, 330))
    await screen.findByRole('heading', { level: 1, name: 'Dashboard' })

    expect(screen.getByRole('progressbar', { name: 'Progress to next level' })).toBeInTheDocument()
    const ghost = screen.getByRole('region', { name: 'Record Ghost' })
    expect(ghost).toHaveTextContent(/km behind/)
    expect(ghost).toHaveTextContent('31:05') // women's 10K record ghost, never a name
    expect(ghost).toHaveTextContent('Your best 10K, estimated')
    expect(screen.getByRole('region', { name: /Gap to goal pace/ })).toHaveTextContent(
      '15 s/km slower',
    )

    for (const title of [
      'Pace vs goal',
      'Gap to goal, trend',
      'Where you’re missing: by session',
      'Weekly km',
      'Longest run vs the spike limit',
    ]) {
      expect(screen.getByRole('region', { name: title })).toBeInTheDocument()
    }
    expect(screen.queryByText(/km splits/)).not.toBeInTheDocument()
  })

  it('says "adjusted for climbing" only when it is, and keeps the real pace in the table', async () => {
    const runs = series('2026-11-01', 4, 360, { elevationGainM: 160 }) // 8 km count as 9.6
    openDashboard(runs)
    const card = await screen.findByRole('region', { name: 'Pace vs goal' })
    expect(card).toHaveTextContent('up is faster. Adjusted for climbing.')
    for (const name of ['Gap to goal, trend', 'Where you’re missing: by session']) {
      expect(screen.getByRole('region', { name })).toHaveTextContent('Adjusted for climbing.')
    }
    expect(screen.getByRole('region', { name: /Gap to goal pace/ })).toHaveTextContent(
      'On goal pace',
    )
    fireEvent.click(within(card).getByRole('button', { name: /as a table/ }))
    const row = within(card).getAllByRole('row')[1]
    expect(row).toHaveTextContent('6:00 /km')
    expect(row).toHaveTextContent('5:00 /km')
  })

  it('says nothing about climbing on flat runs', async () => {
    openDashboard(series('2026-11-01', 4, 360, { elevationGainM: 0 }))
    const card = await screen.findByRole('region', { name: 'Pace vs goal' })
    expect(screen.queryByText(/[Aa]djusted for climbing/)).toBeNull()
    fireEvent.click(within(card).getByRole('button', { name: /as a table/ }))
    expect(within(card).getAllByRole('columnheader')).toHaveLength(4)
  })

  it('switches a chart to its table and back', async () => {
    openDashboard(series('2026-11-01', 4, 330))
    const card = await screen.findByRole('region', { name: 'Weekly km' })
    const toggle = within(card).getByRole('button', { name: 'Show Weekly km as a table' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    const table = within(card).getByRole('table', { name: 'Weekly km' })
    // 3M by default: 2 Aug to 1 Nov falls in 14 Monday-to-Sunday weeks, plus the header.
    expect(within(table).getAllByRole('row')).toHaveLength(15)
    expect(table).toHaveTextContent('26 Oct')

    fireEvent.click(toggle)
    expect(within(card).queryByRole('table')).not.toBeInTheDocument()
  })

  it('switches pace to "as run" and km to months or years inside their cards', async () => {
    openDashboard(series('2026-11-01', 4, 360, { elevationGainM: 160 }))
    const pace = await screen.findByRole('region', { name: 'Pace vs goal' })
    fireEvent.click(within(pace).getByRole('radio', { name: 'As run, not adjusted' }))
    expect(pace).not.toHaveTextContent('Adjusted for climbing.')

    const km = screen.getByRole('region', { name: 'Weekly km' })
    fireEvent.click(within(km).getByRole('radio', { name: 'Year' }))
    const yearly = screen.getByRole('region', { name: 'Yearly km' })
    fireEvent.click(within(yearly).getByRole('button', { name: /as a table/ }))
    expect(within(yearly).getAllByRole('row')).toHaveLength(2) // header + 2026
    expect(yearly).toHaveTextContent('2026')
  })

  it('explains regress honestly, with likely reasons', async () => {
    // Easy runs at 5:39 for 4 weeks, then 5:59 at effort 8 → slower AND tired.
    openDashboard([
      ...series('2026-10-04', 12, 339, { type: 'easy', effort: 4 }),
      ...series('2026-11-01', 8, 359, { type: 'easy', effort: 8 }),
    ])
    const regress = await screen.findByRole('region', { name: 'Why your shorts grew back' })
    expect(regress).toHaveTextContent('about 20 s/km slower')
    expect(regress).toHaveTextContent('That usually means tired, not slower.')
  })

  describe('time range', () => {
    const stat = (label: string) => screen.getByText(label, { selector: 'dt' }).nextSibling
    // A year ago at 6:00, the last month at 5:30.
    const history = () => [...series('2025-12-01', 10, 360), ...series('2026-11-01', 10, 330)]

    const picker = () => screen.findByRole('button', { name: /^Time range:/ })
    const hero = () => screen.getByRole('region', { name: /Gap to goal pace/ })

    it('starts on 3M, and every number follows the range you pick', async () => {
      openDashboard(history())
      const range = await picker()
      expect(range).toHaveAccessibleName('Time range: 3 months')
      expect(stat('Runs')).toHaveTextContent('10')
      expect(stat('Distance')).toHaveTextContent('80')
      expect(hero()).toHaveTextContent('Average of 10 runs')

      fireEvent.click(range)
      fireEvent.click(screen.getByRole('button', { name: '2 years' }))
      expect(window.location.hash).toContain('range=2y')
      expect(range).toHaveAccessibleName('Time range: 2 years')
      expect(stat('Runs')).toHaveTextContent('20')
      expect(stat('Distance')).toHaveTextContent('160')
      // The hero follows too: the average over both years, and how it moved.
      expect(hero()).toHaveTextContent('Average of 20 runs')
      expect(hero()).toHaveTextContent('2 years')
      expect(hero()).toHaveTextContent('30 s/km closer than at the start of this range.')
      // The hero draws the gap over the range, against the goal line.
      expect(
        within(hero()).getByRole('img', { name: /^Gap to goal pace, 5-run average/ }),
      ).toBeInTheDocument()
      expect(screen.getByRole('region', { name: 'What you ran: by session' })).toBeInTheDocument()
      // Two years: one bar per week.
      expect(screen.getByRole('region', { name: 'Weekly km' })).toBeInTheDocument()
    })

    it('opens as boxes with the current range marked, and Escape closes it', async () => {
      openDashboard(history())
      const range = await picker()
      fireEvent.click(range)
      const boxes = within(screen.getByRole('group', { name: 'Time range' }))
      expect(boxes.getAllByRole('button')).toHaveLength(8)
      expect(boxes.getByRole('button', { pressed: true })).toHaveAccessibleName('3 months')
      fireEvent.keyDown(document, { key: 'Escape' })
      expect(screen.queryByRole('group', { name: 'Time range' })).not.toBeInTheDocument()
      expect(range).toHaveFocus()
    })

    it('shows one kind of session: its numbers, its runs, and no comparison between sessions', async () => {
      openDashboard([...history(), ...series('2026-10-30', 1, 300, { id: 'race', type: 'race' })])
      const range = await picker()
      fireEvent.click(range)
      const boxes = within(screen.getByRole('group', { name: 'Sessions' }))
      expect(boxes.getByRole('button', { pressed: true })).toHaveAccessibleName('All sessions')
      fireEvent.click(boxes.getByRole('button', { name: 'Race' }))
      expect(window.location.hash).toContain('session=race')
      expect(range).toHaveAccessibleName('Time range: 3 months, only Race')
      expect(stat('Runs')).toHaveTextContent('1')
      const list = screen.getByRole('region', { name: 'Race runs' })
      expect(within(list).getAllByRole('listitem')).toHaveLength(1)
      expect(
        screen.queryByRole('region', { name: 'What you ran: by session' }),
      ).not.toBeInTheDocument()

      // It stays open for more: both kinds together, and now they can be compared.
      fireEvent.click(boxes.getByRole('button', { name: 'Zone 2' }))
      expect(range).toHaveAccessibleName('Time range: 3 months, only Zone 2, Race')
      expect(stat('Runs')).toHaveTextContent('11')
      expect(screen.getByRole('region', { name: 'Picked runs' })).toBeInTheDocument()
      expect(screen.getByRole('region', { name: 'What you ran: by session' })).toBeInTheDocument()
      fireEvent.click(boxes.getByRole('button', { name: 'Zone 2' }))
      fireEvent.click(boxes.getByRole('button', { name: 'Race' })) // none left means all
      expect(boxes.getByRole('button', { pressed: true })).toHaveAccessibleName('All sessions')
      fireEvent.click(screen.getByRole('button', { name: 'Close' }))
      expect(screen.queryByRole('group', { name: 'Sessions' })).not.toBeInTheDocument()
      expect(range).toHaveFocus()
      expect(window.location.hash).not.toContain('session')
      expect(stat('Runs')).toHaveTextContent('11')
    })

    it('keeps the range from the address', async () => {
      openDashboard(history(), '#/?range=1m')
      expect(await picker()).toHaveAccessibleName('Time range: 1 month')
      expect(stat('Runs')).toHaveTextContent('10')
    })

    it('keeps the range when an old #/dashboard bookmark is opened', async () => {
      openDashboard(history(), '#/dashboard?range=1y')
      expect(await picker()).toHaveAccessibleName('Time range: 1 year')
      expect(window.location.hash).toBe('#/?range=1y')
    })

    it('says when your runs start later than the range', async () => {
      openDashboard(series('2026-11-01', 4, 330), '#/?range=1y')
      await picker()
      expect(hero()).toHaveTextContent('since Mon 26 Oct')
    })

    it('shows an empty range plainly, with a way to log', async () => {
      openDashboard(series('2025-06-01', 4, 330), '#/?range=1m')
      expect(
        await screen.findByRole('heading', { name: 'No runs in this range' }),
      ).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Log a run' })).toHaveAttribute('href', '#/log')
      expect(screen.queryByRole('region', { name: 'Pace vs goal' })).not.toBeInTheDocument()
      // The sample runner is a trail runner: the empty range speaks in the trail voice.
      const text = screen.getByText(/Pick a longer range to see older runs\./).textContent ?? ''
      expect(FAMILY_LINES.trail.emptyRange.filter((l) => text.startsWith(l))).toHaveLength(1)
    })

    it('adds the year when your runs start in an earlier one', async () => {
      openDashboard(series('2025-03-14', 1, 330), '#/?range=5y')
      await picker()
      expect(hero()).toHaveTextContent('since Fri 14 Mar 2025')
    })

    it('groups years of runs by month', async () => {
      openDashboard(
        [...series('2022-03-01', 6, 360), ...series('2026-11-01', 6, 330)],
        '#/?range=all',
      )
      const card = await screen.findByRole('region', { name: 'Monthly km' })
      fireEvent.click(within(card).getByRole('button', { name: /as a table/ }))
      const rows = within(card).getAllByRole('row')
      expect(rows[1]).toHaveTextContent('Feb 2022')
      expect(rows.at(-1)).toHaveTextContent('Nov 2026')
    })
  })
})
