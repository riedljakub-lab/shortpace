import { act, fireEvent, render, screen } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from './authContext'
import { RequireLogin } from './RequireLogin'
import { AppShell } from '../layout/AppShell'
import { LoginPage } from '../features/auth/LoginPage'
import { DataStep } from '../features/onboarding/steps/DataStep'
import { INITIAL_DRAFT, type OnboardingDraft } from '../features/onboarding/draft'
import { runLog } from '../storage/storage'
import { sampleRun } from '../test/fixtures'

function Where() {
  return <p>at {useLocation().pathname}</p>
}

const app = (status: string, path: string) => (
  <AuthContext value={{ status, account: null, logIn: vi.fn() } as unknown as AuthContextValue}>
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="login" element={<Where />} />
        <Route element={<RequireLogin />}>
          <Route path="*" element={<Where />} />
        </Route>
      </Routes>
    </MemoryRouter>
  </AuthContext>
)

beforeEach(() => localStorage.clear())

describe('logged out, where accounts exist', () => {
  it.each(['/', '/settings', '/messages'])('%s sends you to Log in', (path) => {
    render(app('out', path))
    expect(screen.getByText('at /login')).toBeInTheDocument()
  })

  it.each(['in', 'unavailable', 'loading'])('%s keeps you on the page', (status) => {
    render(app(status, '/settings'))
    expect(screen.getByText('at /settings')).toBeInTheDocument()
  })

  it('the logo leads to Log in when logged out, and home when logged in', () => {
    const shell = (status: string) => (
      <AuthContext value={{ status, account: null } as unknown as AuthContextValue}>
        <MemoryRouter>
          <AppShell />
        </MemoryRouter>
      </AuthContext>
    )
    const { unmount } = render(shell('out'))
    expect(screen.getByRole('link', { name: 'ShortPace home' })).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument()
    unmount()
    render(shell('unavailable'))
    expect(screen.getByRole('link', { name: 'ShortPace home' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument()
  })
})

describe('the header offers the other way in', () => {
  const at = (path: string) => (
    <AuthContext value={{ status: 'out', account: null } as unknown as AuthContextValue}>
      <MemoryRouter initialEntries={[path]}>
        <AppShell />
      </MemoryRouter>
    </AuthContext>
  )
  it('on Log in: New account', () => {
    render(at('/login'))
    expect(screen.getByRole('link', { name: 'New account' })).toHaveAttribute('href', '/onboarding')
    expect(screen.queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument()
  })
  it.each(['/onboarding', '/reset', '/privacy'])('on %s: Log in', (path) => {
    render(at(path))
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('link', { name: 'New account' })).not.toBeInTheDocument()
  })
})

describe('runs saved in this browser before accounts', () => {
  const login = () =>
    render(
      <AuthContext value={{ status: 'out', logIn: vi.fn() } as unknown as AuthContextValue}>
        <MemoryRouter>
          <LoginPage />
        </MemoryRouter>
      </AuthContext>,
    )

  it('Log in mentions them, and only when there are some', () => {
    const { unmount } = login()
    expect(screen.getByText(/New here\?/)).toBeInTheDocument()
    unmount()
    runLog.saveRuns([sampleRun(), sampleRun({ id: 'run-2', date: '2026-11-22' })])
    login()
    expect(screen.getByText(/This browser has 2 runs saved from before/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '#/onboarding',
    )
  })

  function step(online: boolean) {
    const seen: { draft: OnboardingDraft } = { draft: { ...INITIAL_DRAFT } }
    function Harness() {
      const [d, setD] = useState(seen.draft)
      useEffect(() => {
        seen.draft = d
      }, [d])
      return (
        <DataStep
          draft={d}
          update={(patch) => setD((old) => ({ ...old, ...patch }))}
          errors={{}}
          online={online}
        />
      )
    }
    const view = render(<Harness />)
    return { get: () => seen.draft, unmount: view.unmount }
  }

  it('onboarding offers to bring them, without heart rate', async () => {
    runLog.saveRuns([
      sampleRun({ avgHeartRate: 150, maxHeartRate: 170 }),
      sampleRun({ id: 'run-2' }),
    ])
    const { get } = step(true)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Use these 2 runs' })))
    expect(get().hasData).toBe(true)
    expect(get().runs).toHaveLength(2)
    expect(screen.getByText(/heart rate/i)).toBeInTheDocument() // says what was left out
    expect(
      get().runs.some((r) => r.avgHeartRate !== undefined || r.maxHeartRate !== undefined),
    ).toBe(false)
  })

  it('no saved runs, or no account to bring them to: no offer', () => {
    const { unmount } = step(true)
    expect(screen.queryByRole('button', { name: /Use these/ })).not.toBeInTheDocument()
    unmount()
    runLog.saveRuns([sampleRun()])
    step(false)
    expect(screen.queryByRole('button', { name: /Use these/ })).not.toBeInTheDocument()
  })
})
