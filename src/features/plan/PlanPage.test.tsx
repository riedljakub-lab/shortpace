import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import type { Profile } from '../../domain/types'
import { PROFILE_KEY, PROFILE_VERSION } from '../../storage/storage'
import { SAMPLE_PROFILE } from '../../test/fixtures'
import { fetchAllPages } from '../../appPages'

beforeAll(fetchAllPages) // pages are fetched on first open; tests don't wait for that
/** This week's days, Monday first: the days that were are listed under the ones to come. */
const weekDays = () =>
  ['Earlier this week', /sessions$/].flatMap((name) => {
    const list = screen.queryByRole('list', { name })
    return list ? within(list).getAllByRole('listitem') : []
  })

// SAMPLE_PROFILE: experienced Trail Goat, 10K, runs Tue/Thu/Sat, long run Saturday,
// longest run 8 km, started Sat 21 Nov 2026.
function open(hash: string, profile: Profile = SAMPLE_PROFILE) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify({ version: PROFILE_VERSION, profile }))
  window.location.hash = hash
  render(<App />)
}

describe('Plan page', () => {
  beforeEach(() => {
    localStorage.clear()
    // Freeze "today" so the test gives the same answer on any day CI runs it.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 21, 12, 0)) // Sat 21 Nov 2026
  })
  afterEach(() => vi.useRealTimers())

  it('shows the draft label and this week’s 7 days', () => {
    open('#/plan')
    expect(screen.queryByText(/Draft plan/)).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Week 1 · Build phase' })).toBeInTheDocument()

    const days = weekDays()
    expect(days).toHaveLength(7)
    // The quality session is placed far from the Saturday long run.
    expect(days[1]).toHaveTextContent('Tempo intervals')
    expect(days[3]).toHaveTextContent('Zone 2 run')
    expect(days[3]).toHaveTextContent('40:00')
    // The note sits with the session.
    expect(days[3]).toHaveTextContent('Relaxed pace. You should be able to chat.')
    // Long run: 8 km recent longest + 10% = 8.8 → rounded down to 8.5 km.
    expect(days[5]).toHaveTextContent('Long run')
    expect(days[5]).toHaveTextContent('8.5 km')
    expect(days[5]).toHaveTextContent('Key run')
    expect(screen.queryByText('Hard')).toBeNull()
    expect(days[5]).toHaveAttribute('aria-current', 'date')
    // Today leads the list; Monday to Friday are under it, as the days that were.
    const coming = within(screen.getByRole('list', { name: /sessions$/ })).getAllByRole('listitem')
    expect(coming).toHaveLength(2)
    expect(coming[0]).toHaveAttribute('aria-current', 'date')
    expect(screen.getByRole('heading', { name: 'Earlier this week' })).toBeInTheDocument()
    expect(days[6]).toHaveTextContent('Rest day')
  })

  it('looks ahead week by week', () => {
    open('#/plan')
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Next week' }))
    expect(screen.getByRole('heading', { name: 'Week 2 · Build phase' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
    expect(screen.getByRole('heading', { name: 'Week 1 · Build phase' })).toBeInTheDocument()
  })

  it('starts a novice in the base phase with easy running only', () => {
    open('#/plan', { ...SAMPLE_PROFILE, canRun30Min: false })
    expect(screen.getByRole('heading', { name: 'Week 1 · Base phase' })).toBeInTheDocument()
    expect(screen.getByText(/Harder sessions start in week 5/)).toBeInTheDocument()
    expect(screen.queryByText('Tempo intervals')).not.toBeInTheDocument()
  })

  it('shows today’s session on Home', () => {
    open('#/home')
    const today = screen.getByRole('region', { name: 'Today' })
    expect(today).toHaveTextContent('Long run · 8.5 km')
    expect(within(today).getByRole('link', { name: 'See your week' })).toBeInTheDocument()
  })
})
