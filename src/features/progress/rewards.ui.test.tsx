import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../App'
import type { Profile, Run } from '../../domain/types'
import { BADGES_KEY, PROFILE_KEY, PROFILE_VERSION, RUNS_KEY } from '../../storage/storage'
import { SAMPLE_PROFILE, sampleRun } from '../../test/fixtures'
import { FAMILY_LINES } from '../../config/familyVoice'
import { fetchAllPages } from '../../appPages'

beforeAll(fetchAllPages) // pages are fetched on first open; tests don't wait for that
// Any family's after-run line, to prove none shows when it shouldn't.
const ANY_AFTER_RUN = new RegExp(
  Object.values(FAMILY_LINES)
    .flatMap((f) => f.afterRun)
    .map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|'),
)
const lineIn = (p: HTMLElement, lines: readonly string[]) =>
  lines.filter((l) => p.textContent?.includes(l))

// SAMPLE_PROFILE: started Sat 21 Nov 2026, runs Tue/Thu/Sat. Today is Wed 25 Nov.
function open(hash: string, runs: Run[] = [], profile: Profile = SAMPLE_PROFILE) {
  localStorage.setItem(PROFILE_KEY, JSON.stringify({ version: PROFILE_VERSION, profile }))
  localStorage.setItem(RUNS_KEY, JSON.stringify({ version: 1, runs }))
  window.location.hash = hash
  render(<App />)
}

const type = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

function logRun(km: string, time: string, effort = 4) {
  type('Distance (km)', km)
  type(/^Time/, time)
  fireEvent.click(
    screen.getByRole('radio', { name: new RegExp(`^Effort ${Math.ceil(effort / 2)} of 5`) }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Save run' }))
}

const panel = () => screen.queryByRole('region', { name: 'What this earned' })
const shown = () => screen.getByRole('region', { name: 'What this earned' })

describe('Reward after logging', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 25, 12, 0))
  })
  afterEach(() => vi.useRealTimers())

  it('shows XP, coins, new badges and the week, and keeps the badges', () => {
    open('#/log')
    expect(panel()).not.toBeInTheDocument()
    logRun('5', '30:00')

    const p = shown()
    const amount = within(p).getByText('+20 XP · +5 coins')
    expect(amount).toHaveClass('motion-safe:animate-drop')
    expect(p).toHaveTextContent('New badge: First steps')
    expect(p).toHaveTextContent('New badge: 5 km')
    expect(p).toHaveTextContent('This week: 1 of 3 run days')
    expect(p).toHaveTextContent(/Next level, .+: \d+ of \d+ done/)
    expect(p.closest('[aria-live]')).not.toBeNull()
    expect(JSON.parse(localStorage.getItem(BADGES_KEY) ?? '[]')).toEqual(['first-run', 'run-5k'])
    // The sample runner is a trail runner: one line in the trail voice.
    expect(lineIn(p, FAMILY_LINES.trail.afterRun)).toHaveLength(1)
  })

  it('speaks in the voice of your runner’s family', () => {
    open('#/log', [], { ...SAMPLE_PROFILE, look: { runner: 'dog-runner' } })
    logRun('5', '30:00')
    expect(lineIn(shown(), FAMILY_LINES.fun.afterRun)).toHaveLength(1)
    expect(lineIn(shown(), FAMILY_LINES.trail.afterRun)).toHaveLength(0)
  })

  it('explains why a short run earns nothing, without celebrating', () => {
    open('#/log')
    logRun('0.5', '4:00')
    const p = shown()
    expect(p).not.toHaveTextContent(/XP ·/)
    expect(p).toHaveTextContent('Only runs of at least 1 km since you started earn XP and coins')
    expect(p).not.toHaveTextContent('New badge') // badges count runs of 1 km or more too
    expect(p).not.toHaveTextContent(ANY_AFTER_RUN)
  })

  it('lets a big-jump warning speak first, with no animation', () => {
    open('#/log', [sampleRun({ id: 'a', date: '2026-11-24', distanceKm: 8 })])
    logRun('12', '1:10:00')
    const p = shown()
    const amount = within(p).getByText(/XP · \+\d+ coins/)
    expect(amount).not.toHaveClass('motion-safe:animate-drop')
    expect(p).toHaveClass('border')
    expect(p).not.toHaveClass('bg-accent-soft')
    expect(p).not.toHaveTextContent('New badge: 10 km') // a big jump unlocks no distance badge
    const warning = screen.getByText(/Big jump\./)
    expect(warning.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(p).not.toHaveTextContent(ANY_AFTER_RUN) // no joke next to a warning
  })

  it('stays calm when the run makes you tired', () => {
    open('#/log', [
      sampleRun({ id: 'a', date: '2026-11-24', type: 'easy', effort: 8, distanceKm: 5 }),
    ])
    logRun('5', '30:00', 9)
    const amount = within(shown()).getByText(/XP · \+\d+ coins/)
    expect(amount).not.toHaveClass('motion-safe:animate-drop')
    expect(shown()).not.toHaveTextContent(ANY_AFTER_RUN)
  })

  it('goes away as soon as you type the next run', () => {
    open('#/log')
    logRun('5', '30:00')
    expect(panel()).toBeInTheDocument()
    type('Distance (km)', '6')
    expect(panel()).not.toBeInTheDocument()
  })
})

describe('Streak and badges on Home', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 25, 12, 0))
  })
  afterEach(() => vi.useRealTimers())

  it('lists earned badges first, including kept ones the runs no longer show', () => {
    localStorage.setItem(BADGES_KEY, JSON.stringify(['total-500']))
    open('#/home', [sampleRun({ id: 'a', date: '2026-11-24', distanceKm: 5 })])

    const badges = screen.getByRole('region', { name: /Badges/ })
    expect(within(badges).getByRole('heading')).toHaveTextContent('Badges (3 of 12)')
    const items = within(badges).getAllByRole('listitem')
    expect(items.slice(0, 3).every((li) => li.textContent?.includes(', earned'))).toBe(true)
    expect(items.some((li) => li.textContent?.includes('500 km'))).toBe(true)
    expect(items[3]).toHaveTextContent(', not yet')

    const streak = screen.getByRole('region', { name: 'Week streak' })
    expect(streak).toHaveTextContent('Your first complete week starts your streak')
    expect(streak).toHaveTextContent('This week: 1 of 3 run days')
  })

  it('shows the streak line on this week’s plan', () => {
    open('#/plan', [sampleRun({ id: 'a', date: '2026-11-24', distanceKm: 5 })])
    expect(screen.getByText(/This week: 1 of 3 run days/)).toBeInTheDocument()
  })
})
