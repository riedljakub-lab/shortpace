import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GarminDesk } from '../../data/garminDesk'
import { GarminCard } from './GarminCard'

function fakeDesk(over: Partial<GarminDesk> = {}): GarminDesk {
  return {
    allowed: vi.fn(() => Promise.resolve(true)),
    link: vi.fn(() => Promise.resolve(null)),
    start: vi.fn(() => Promise.resolve({ url: 'https://connect.garmin.com/oauth2Confirm?x=1' })),
    finish: vi.fn(() => Promise.resolve('connected' as const)),
    disconnect: vi.fn(() => Promise.resolve(true)),
    ...over,
  }
}

function Where() {
  const l = useLocation()
  return <output aria-label="address">{l.pathname + l.search}</output>
}

async function show(desk: GarminDesk, at = '/settings') {
  render(
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route
          path="/settings"
          element={
            <>
              <GarminCard desk={desk} />
              <Where />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  )
  await act(async () => {})
}

afterEach(() => vi.restoreAllMocks())

describe('GarminCard', () => {
  it('stays hidden for accounts that are not on the list', async () => {
    await show(fakeDesk({ allowed: () => Promise.resolve(false) }))
    expect(screen.queryByRole('heading', { name: 'Garmin Connect' })).toBeNull()
  })

  it('sends the runner to Garmin Connect to log in', async () => {
    const assign = vi.fn()
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, assign })
    await show(fakeDesk())
    expect(screen.getByRole('heading', { name: 'Garmin Connect' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Connect Garmin Connect' }))
    await act(async () => {})
    expect(assign).toHaveBeenCalledWith('https://connect.garmin.com/oauth2Confirm?x=1')
  })

  it('says why connecting could not start', async () => {
    await show(fakeDesk({ start: () => Promise.resolve('too-many') }))
    fireEvent.click(screen.getByRole('button', { name: 'Connect Garmin Connect' }))
    expect(await screen.findByText(/wait 10 minutes/)).toBeTruthy()
  })

  it('finishes once when Garmin sends the runner back, and clears the code from the address', async () => {
    const desk = fakeDesk()
    await show(desk, `/settings?garmin=finish&code=abc&state=${'S'.repeat(43)}`)
    expect(desk.finish).toHaveBeenCalledTimes(1)
    expect(desk.finish).toHaveBeenCalledWith('abc', 'S'.repeat(43))
    expect(screen.getByLabelText('address').textContent).toBe('/settings')
    expect(screen.getByText(/is connected/)).toBeTruthy()
  })

  it('explains a Garmin account that already feeds someone else', async () => {
    await show(
      fakeDesk({ finish: () => Promise.resolve('taken') }),
      `/settings?garmin=finish&code=abc&state=${'S'.repeat(43)}`,
    )
    expect(screen.getByText(/another ShortPace account/)).toBeTruthy()
  })

  it('takes a no from Garmin calmly and asks nothing of the server', async () => {
    const desk = fakeDesk()
    await show(desk, '/settings?garmin=denied')
    expect(desk.finish).not.toHaveBeenCalled()
    expect(screen.getByText(/wasn’t connected/)).toBeTruthy()
  })

  it('shows the link, warns when activity sharing is off, and disconnects after a yes', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const desk = fakeDesk({
      link: () => Promise.resolve({ connectedAt: '2026-12-20T10:00:00Z', activityExport: false }),
    })
    await show(desk)
    expect(screen.getByText(/Connected since 20 Dec 2026/)).toBeTruthy()
    expect(screen.getByText(/Activity sharing is off/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
    expect(await screen.findByText('Garmin Connect is disconnected.')).toBeTruthy()
    expect(desk.disconnect).toHaveBeenCalledTimes(1)
  })
})
