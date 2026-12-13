import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import hilly from '../../../fixtures/garmin-trail-hilly.csv?raw'
import messy from '../../../fixtures/garmin-english-messy.csv?raw'
import App from '../../App'
import { PROFILE_KEY, RUNS_KEY } from '../../storage/storage'
import { draftGoalCheck, draftToAccount, INITIAL_DRAFT, stepsFor, validateStep } from './draft'
import { sampleRun } from '../../test/fixtures'
import { fetchAllPages } from '../../appPages'

beforeAll(fetchAllPages) // pages are fetched on first open; tests don't wait for that
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const choose = (name: string | RegExp) => fireEvent.click(screen.getByRole('radio', { name }))
const heading = (name: string) => screen.getByRole('heading', { level: 1, name })

function toData(category: RegExp, goal = '5:00') {
  window.location.hash = '#/onboarding'
  render(<App />)
  type('Nickname', 'Tester')
  choose('Women')
  press('Next')
  choose(/^10K/)
  type(/Goal pace/, goal)
  press('Next')
  schedule()
  choose(category)
  choose('Yes')
}
async function upload(text: string) {
  const file = new File([text], 'Activities.csv', { type: 'text/csv' })
  await act(async () =>
    fireEvent.change(screen.getByLabelText('Choose a Garmin CSV export'), {
      target: { files: [file] },
    }),
  )
  await screen.findByRole('heading', { name: /found$/ })
}
function schedule() {
  press(/^Birth year/)
  fireEvent.click(screen.getByRole('button', { name: '1990' }))
  for (const d of ['Tuesday', 'Saturday'])
    fireEvent.click(screen.getByRole('checkbox', { name: d }))
  press('Next')
}

describe('onboarding with a file', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 30, 12))
  })
  afterEach(() => vi.useRealTimers())

  it('previews climbing, asks about the gaps, skips the fitness questions and keeps the runs', async () => {
    toData(/^Trail/)
    await upload(hilly)
    const table = screen.getByRole('table')
    expect(within(table).getByText('1200 m up')).toBeInTheDocument()
    expect(within(table).getByText('0 m up')).toBeInTheDocument() // flat…
    expect(within(table).getByText('climbing unknown')).toBeInTheDocument() // …is not unknown
    press('Yes, use 5 runs')
    expect(screen.getByText(/They’re saved with your/)).toBeInTheDocument()

    press('Next') // terrain is still missing
    expect(screen.getByText('Choose the closest one.')).toBeInTheDocument()
    choose(/^Rolling/)
    press('Next')

    expect(heading('Reality check')).toBeInTheDocument() // no fitness step
    expect(screen.getByText(/Based on your run on/)).toHaveTextContent(
      '9 km in 52:00, 90 m up (estimated from your answer). That counts like 9.9 flat km.', // not the broken 1200 m run
    )
    expect(screen.getByText(/as hilly as your runs/)).toBeInTheDocument()
    press('Finish')
    expect(JSON.parse(localStorage.getItem(RUNS_KEY) ?? '{}').runs).toHaveLength(5)
    expect(JSON.parse(localStorage.getItem(PROFILE_KEY) ?? '{}').profile).toMatchObject({
      category: 'trail',
      longestRunKm30d: 16,
    })
  })

  it('asphalt without climbing is simply flat: no question', async () => {
    toData(/^Asphalt/)
    await upload(messy)
    press(/^Yes, use \d+ runs/)
    press('Next')
    expect(heading('Reality check')).toBeInTheDocument()
  })

  it('an ambitious goal can take the suggestion or stay', async () => {
    toData(/^Asphalt/, '3:00')
    await upload(hilly)
    press('Yes, use 5 runs')
    press('Next')
    expect(screen.getByText('That’s a long-term goal.')).toBeInTheDocument()
    const suggestion = screen.getByRole('button', { name: /^Use \d:\d\d \/km/ })
    fireEvent.click(suggestion)
    expect(screen.getByText('Within reach.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Use / })).not.toBeInTheDocument()
  })

  it('does not continue with a file that was only opened', async () => {
    toData(/^Asphalt/)
    press('Next')
    expect(screen.getByText(/Choose your file/)).toBeInTheDocument()
    await upload(hilly)
    press('Next')
    expect(heading('Your running')).toBeInTheDocument()
  })

  it('a new file replaces the old one', async () => {
    toData(/^Asphalt/)
    await upload(hilly)
    press('Yes, use 5 runs')
    await upload(messy)
    press('Next')
    expect(heading('Your running')).toBeInTheDocument() // old runs no longer count
  })

  it('an unreadable file says so', async () => {
    toData(/^Asphalt/)
    const file = new File([''], 'x.csv')
    await act(async () =>
      fireEvent.change(screen.getByLabelText('Choose a Garmin CSV export'), {
        target: { files: [file] },
      }),
    )
    expect(await screen.findByText(/no rows we can read/)).toBeInTheDocument()
  })
})

describe('draft with runs', () => {
  const now = new Date(2026, 10, 30, 12)
  const draft = {
    ...INITIAL_DRAFT,
    sex: 'women' as const,
    nickname: 'Runner',
    realName: 'Test Runner',
    distanceClass: '10k' as const,
    goalPace: '5:00',
    category: 'trail' as const,
    hasData: true,
    birthYear: 1990,
    runDays: ['tue' as const, 'sat' as const],
    runs: [sampleRun({ date: '2026-11-20', elevationGainM: 80 })],
  }
  it('skips fitness only with data, and login and confirm only without a backend', () => {
    expect(stepsFor(draft, true)).toEqual([
      'login',
      'runner',
      'goal',
      'schedule',
      'data',
      'check',
      'confirm',
    ])
    expect(stepsFor({ ...draft, hasData: false }, false)).toContain('fitness')
    expect(stepsFor(draft, false)).not.toContain('login')
    expect(stepsFor(draft, false)).not.toContain('confirm')
    // Already logged in (say, by the emailed link): no login to make, but still the last step.
    expect(stepsFor(draft, true, true)).toEqual([
      'runner',
      'goal',
      'schedule',
      'data',
      'check',
      'confirm',
    ])
    expect(validateStep('fitness', draft)).toEqual({})
  })
  it('sends runs, climbing and the goal’s hills; leaves fitness to be worked out', () => {
    const a = draftToAccount(draft, now)
    expect(a.runs).toHaveLength(1)
    expect(a.runs[0]).toMatchObject({ elevation_gain_m: 80 })
    expect(a.runs[0]).not.toHaveProperty('id')
    expect(a.runner).toMatchObject({
      category: 'trail',
      can_run_30_min: null,
      ran_regularly_3_months: null,
      goal_elevation_m: 100,
      baseline: { kind: 'unknown' },
    })
    expect(a.runner.goal_status).not.toBe('unchecked')
  })
  it('changing the answer to No drops the file’s runs', () => {
    const no = {
      ...draft,
      hasData: false,
      longestRunKm: '5',
      canRun30Min: true,
      ranRegularly3Months: true,
      baselineKind: 'unknown' as const,
    }
    expect(draftToAccount(no, now).runs).toEqual([])
    expect(draftGoalCheck(no, now).evidence).toBeNull()
  })
})
