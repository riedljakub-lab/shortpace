import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { PROFILE_KEY, PROFILE_VERSION } from './storage/storage'
import { SAMPLE_PROFILE } from './test/fixtures'
import { SAFETY_LINE } from './config/safety'
import { fetchAllPages } from './appPages'

beforeAll(fetchAllPages) // pages are fetched on first open; tests don't wait for that
function saveSampleProfile() {
  localStorage.setItem(
    PROFILE_KEY,
    JSON.stringify({ version: PROFILE_VERSION, profile: SAMPLE_PROFILE }),
  )
}

const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next' }))
const heading = (name: string | RegExp) => screen.getByRole('heading', { level: 1, name })
/** The Dashboard is the landing page; its chart library loads on its own, so wait for it. */
const landing = () => screen.findByRole('heading', { level: 1, name: 'Dashboard' })
/** Home opens from your runner's head in the app bar. */
const goHome = () => fireEvent.click(screen.getByRole('link', { name: /^Your runner/ }))
const pickIn = (group: string | RegExp, option: string | RegExp) =>
  fireEvent.click(
    within(screen.getByRole('group', { name: group })).getByRole('radio', { name: option }),
  )

interface Answers {
  distance?: RegExp
  canRun30Min?: 'Yes' | 'No'
  regular?: 'Yes' | 'No'
  baseline?: 'easy' | 'race' | 'unknown'
  goal?: string
}

/** Clicks through onboarding like a user, stopping on the Reality check step. */
function goToRealityCheck({
  distance = /^Half marathon/,
  canRun30Min = 'Yes',
  regular = 'Yes',
  baseline = 'easy',
  goal = '5:40',
}: Answers = {}) {
  fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'Tester' } })
  pickIn('Race category', 'Men')
  pickIn('Your runner', /^Trail runner/)
  next()

  expect(heading('Your goal')).toBeInTheDocument()
  expect(screen.queryByRole('group', { name: 'Race category' })).not.toBeInTheDocument() // asked once
  pickIn('Your distance', distance)
  fireEvent.change(screen.getByRole('textbox', { name: /Goal pace/ }), { target: { value: goal } })
  // No backend here, so no real name and no coach box: they belong to accounts.
  expect(screen.queryByLabelText('Real name')).not.toBeInTheDocument()
  expect(screen.queryByRole('checkbox', { name: /I am also a coach/ })).not.toBeInTheDocument()
  next()

  expect(heading('Age and schedule')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /^Birth year/ }))
  fireEvent.click(screen.getByRole('button', { name: String(new Date().getFullYear() - 37) }))
  expect(screen.getByRole('status')).toHaveTextContent('Your age category: M35')
  for (const day of ['Tuesday', 'Thursday', 'Saturday']) {
    fireEvent.click(screen.getByRole('checkbox', { name: day }))
  }
  expect(screen.queryByLabelText('Long-run day')).not.toBeInTheDocument()
  next()

  expect(heading('Your running')).toBeInTheDocument()
  pickIn('What do you run?', /^Universal/)
  pickIn('Do you have running data?', 'No')
  next()

  expect(heading('Where are you starting from?')).toBeInTheDocument()
  fireEvent.change(screen.getByRole('textbox', { name: /Longest run/ }), { target: { value: '9' } })
  pickIn('Can you run 30 minutes non-stop?', canRun30Min)
  pickIn('Have you run regularly (most weeks) in the last 3 months?', regular)
  if (baseline === 'easy') {
    fireEvent.click(screen.getByRole('radio', { name: /^My easy pace/ }))
    fireEvent.change(screen.getByRole('textbox', { name: /Easy pace/ }), {
      target: { value: '6:20' },
    })
  } else if (baseline === 'race') {
    fireEvent.click(screen.getByRole('radio', { name: /^A recent race time/ }))
    fireEvent.change(screen.getByRole('textbox', { name: /Finish time/ }), {
      target: { value: '25:00' },
    })
  } else {
    fireEvent.click(screen.getByRole('radio', { name: /^I don’t know/ }))
  }
  next()

  expect(heading('Reality check')).toBeInTheDocument()
}

describe('App', () => {
  beforeEach(() => {
    localStorage.clear()
    window.location.hash = ''
  })

  it('sends a new visitor straight to the avatar screen', () => {
    render(<App />)
    expect(heading('Your runner')).toBeInTheDocument()
    expect(screen.getByText('Choose Women or Men to see the runners.')).toBeInTheDocument()
    pickIn('Race category', 'Women')
    expect(screen.getByRole('radio', { name: /^Marathoner/ })).toBeChecked()
    expect(screen.getAllByRole('radio', { name: /^(?!Women|Men)/ })).toHaveLength(6) // the free runners
    expect(screen.getByRole('radio', { name: /^Gym girlie/ })).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /^Gym bro/ })).toBeNull()
    pickIn('Race category', 'Men')
    expect(screen.getByRole('radio', { name: /^Gym bro/ })).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: /^Gym girlie/ })).toBeNull()
  })

  it('has no color theme switch (one brand palette, light only)', () => {
    render(<App />)
    expect(screen.queryByRole('group', { name: 'Color theme' })).not.toBeInTheDocument()
  })

  it('shows the saved profile on Home and navigates between sections', async () => {
    saveSampleProfile()
    render(<App />)
    expect(await landing()).toBeInTheDocument()
    goHome()
    expect(heading('Training for the 10K')).toBeInTheDocument()
    const [planLink] = screen.getAllByRole('link', { name: 'Plan' })
    if (!planLink) throw new Error('Plan link not found')
    fireEvent.click(planLink)
    expect(heading('Your plan')).toBeInTheDocument()
  })
})

describe('Onboarding', () => {
  beforeEach(() => {
    localStorage.clear()
    window.location.hash = ''
  })

  it('blocks Next until the nickname is there, and explains why', () => {
    render(<App />)
    next()
    expect(screen.getByText('Enter a nickname of 2 to 24 characters.')).toBeInTheDocument()
    expect(heading('Your runner')).toBeInTheDocument()
  })

  it('the race category is required, and never changes the runner', () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'Tester' } })
    for (const name of ['Women', 'Men'])
      expect(screen.getByRole('radio', { name })).not.toBeChecked()
    next()
    expect(screen.getByText('Choose your race category.')).toBeInTheDocument()
    pickIn('Race category', 'Women')
    pickIn('Your runner', /^Gym girlie/)
    pickIn('Race category', 'Men')
    expect(screen.getByRole('radio', { name: /^Gym bro/ })).toBeChecked() // same runner, men's variant
  })

  it('walks every step and saves the profile', async () => {
    render(<App />)
    goToRealityCheck()

    // 6:20 easy → ~5:05 5K race pace → predicts ~5:33/km for the half. Goal 5:40 is within reach.
    expect(screen.getByText('Within reach.')).toBeInTheDocument()
    expect(screen.queryByText(SAFETY_LINE)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))

    expect(await landing()).toBeInTheDocument()
    goHome()
    expect(heading('Training for the Half marathon')).toBeInTheDocument()
    expect(screen.getByText('Locked for 30 more days')).toBeInTheDocument()

    const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? '{}')
    expect(saved.profile).toMatchObject({
      look: { runner: 'trail-runner' },
      distanceClass: 'half',
      sex: 'men',
      age: 37,
      runDays: ['tue', 'thu', 'sat'],
      longRunDay: 'sat',
      baseline: { kind: 'easyPace', secPerKm: 380 },
      goalPaceSecPerKm: 340,
    })
  })

  it('tells you on the landing page when the browser refused to save', async () => {
    render(<App />)
    goToRealityCheck()
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))
    setItem.mockRestore()
    expect(await landing()).toBeInTheDocument()
    expect(screen.getByText(/didn’t let us save your profile/)).toBeInTheDocument()
  })

  it('warns when the goal is faster than the prediction, but lets you keep it', async () => {
    render(<App />)
    // 25:00 5K predicts 52:07 for 10K (5:13/km). Goal 5:00/km is 13 s/km faster.
    goToRealityCheck({ distance: /^10K/, baseline: 'race', goal: '5:00' })
    expect(screen.getByText('Ambitious goal.')).toBeInTheDocument()
    expect(screen.getByText(/13 s\/km \(4.2%\)/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))
    expect(await landing()).toBeInTheDocument()
    goHome()
    expect(heading('Training for the 10K')).toBeInTheDocument()
  })

  it('gives a novice marathoner a strong warning, a path, and the safety line', async () => {
    render(<App />)
    goToRealityCheck({
      distance: /^Marathon/,
      canRun30Min: 'No',
      baseline: 'unknown',
      goal: '7:00',
    })

    expect(screen.getByText('A marathon is a big first goal.')).toBeInTheDocument()
    expect(screen.getByText('Base phase first.')).toBeInTheDocument()
    expect(screen.queryByText(SAFETY_LINE)).not.toBeInTheDocument()
    const path = screen.getByRole('list')
    expect(
      within(path)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['5K', '→10K', '→Half marathon', '→Marathon'])

    // One tap follows the advice; the warning goes away, the safety line stays (still a novice).
    fireEvent.click(screen.getByRole('button', { name: 'Switch to 5K instead' }))
    expect(screen.queryByText('A marathon is a big first goal.')).not.toBeInTheDocument()
    expect(screen.getByText('Your goal for the 5K')).toBeInTheDocument()
    expect(screen.queryByText(SAFETY_LINE)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))
    expect(await landing()).toBeInTheDocument()
    goHome()
    expect(heading('Training for the 5K')).toBeInTheDocument()
  })

  it('lets a novice keep the marathon', async () => {
    render(<App />)
    goToRealityCheck({ distance: /^Marathon/, regular: 'No', baseline: 'unknown', goal: '7:00' })
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }))
    expect(await landing()).toBeInTheDocument()
    goHome()
    expect(heading('Training for the Marathon')).toBeInTheDocument()
  })

  it('keeps answers when going Back', () => {
    render(<App />)
    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'Tester' } })
    pickIn('Race category', 'Women')
    pickIn('Your runner', /^Couch to 5K/)
    next()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByLabelText('Nickname')).toHaveValue('Tester')
    expect(screen.getByRole('radio', { name: /^Couch to 5K/ })).toBeChecked()
  })
})

describe('Reality check copy', () => {
  beforeEach(() => {
    localStorage.clear()
    window.location.hash = ''
  })

  it('is candid about very big gaps', () => {
    render(<App />)
    // 25:00 5K → 52:07 10K (5:13/km). Goal 4:00/km is 73 s/km (23.3%) faster.
    goToRealityCheck({ distance: /^10K/, baseline: 'race', goal: '4:00' })
    expect(screen.getByText('That’s a long-term goal.')).toBeInTheDocument()
    expect(screen.queryByText('Ambitious goal.')).not.toBeInTheDocument()
  })
})
