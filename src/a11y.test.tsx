import { render, screen, waitFor } from '@testing-library/react'
import { configureAxe } from 'vitest-axe'
import * as matchers from 'vitest-axe/matchers'
import { beforeEach, describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router'
import App from './App'
import { PrivacyPage } from './features/legal/PrivacyPage'
import { TermsPage } from './features/legal/TermsPage'
import { PROFILE_KEY, PROFILE_VERSION, RUNS_KEY } from './storage/storage'
import { SAMPLE_PROFILE, sampleRun } from './test/fixtures'

expect.extend(matchers)

// jsdom has no layout or colours, so contrast is checked by src/theme/contrast.test.ts instead.
// Both navs are named "Main" in the markup (CSS shows one per screen size); jsdom shows both.
const axe = configureAxe({
  rules: { 'color-contrast': { enabled: false }, 'landmark-unique': { enabled: false } },
})

/** Every screen that works without an account, with some data in it, must pass axe. */
const SCREENS: [name: string, hash: string, signed: 'profile' | 'none'][] = [
  ['Dashboard', '#/', 'profile'],
  ['Home', '#/home', 'profile'],
  ['Plan', '#/plan', 'profile'],
  ['Log a run', '#/log', 'profile'],
  ['Shop', '#/shop', 'profile'],
  ['Settings', '#/settings', 'profile'],
  ['Profile', '#/profile', 'profile'],
  ['Import', '#/import', 'profile'],
  ['Onboarding', '#/onboarding', 'none'],
  ['Log in', '#/login', 'none'],
  ['Reset password', '#/reset', 'none'],
]

describe('accessibility (axe)', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it.each(SCREENS)('%s has no violations', async (_name, hash, signed) => {
    if (signed === 'profile') {
      localStorage.setItem(
        PROFILE_KEY,
        JSON.stringify({ version: PROFILE_VERSION, profile: SAMPLE_PROFILE }),
      )
      localStorage.setItem(
        RUNS_KEY,
        JSON.stringify({
          version: 1,
          runs: [sampleRun({ id: 'a' }), sampleRun({ id: 'b', date: '2026-11-18' })],
        }),
      )
    }
    window.location.hash = hash
    const { container } = render(<App />)
    // The main area has its content once something is in it (lazy parts load a moment later).
    await waitFor(() => expect(screen.getByRole('main')).not.toBeEmptyDOMElement())
    // The Dashboard's charts load after the page: wait until they are there.
    await waitFor(() => expect(screen.queryByText('Loading charts…')).not.toBeInTheDocument())
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('the legal pages (shown only where accounts exist)', () => {
  it.each([
    ['Privacy notice', <PrivacyPage key="p" />],
    ['Terms', <TermsPage key="t" />],
  ])('%s has no violations', async (_name, page) => {
    const { container } = render(<MemoryRouter>{page}</MemoryRouter>)
    expect(await axe(container)).toHaveNoViolations()
  })
})

describe('the axe check itself', () => {
  it('does fail on a real problem, so a pass means something', async () => {
    const { container } = render(<input />)
    await expect(axe(container)).resolves.not.toHaveNoViolations()
  })
})
