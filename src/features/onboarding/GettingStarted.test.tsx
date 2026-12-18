import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../../auth/authContext'
import { DataContext } from '../../data/dataContext'
import type { DataSource } from '../../data/dataSource'
import { rowsToEvents } from '../../data/ledger'
import { WalletContext, type WalletContextValue } from '../../wallet/walletContext'
import { GettingStarted } from './GettingStarted'

const events = (...steps: string[]) =>
  rowsToEvents(
    steps.map((s) => ({
      kind: 'onboarding',
      source_key: `onboarding:${s}`,
      coins: 10,
      xp: 0,
      earned_on: '2026-01-05',
    })),
  )

function show(
  paid: WalletContextValue['events'],
  kind: DataSource['kind'] = 'account',
  isCoach = false,
) {
  const auth = { account: { isCoach } } as unknown as AuthContextValue
  const refresh = vi.fn(async () => undefined)
  render(
    <MemoryRouter>
      <DataContext value={{ source: { kind } as DataSource, reload: vi.fn() }}>
        <WalletContext value={{ events: paid, refresh } as unknown as WalletContextValue}>
          <AuthContext value={auth}>
            <GettingStarted hideable />
          </AuthContext>
        </WalletContext>
      </DataContext>
    </MemoryRouter>,
  )
  return refresh
}

describe('GettingStarted', () => {
  beforeEach(() => localStorage.clear())

  it('lists the open steps with their coins and links', () => {
    const refresh = show(events('runner', 'goal'))
    expect(screen.getByText('40 coins still to earn')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Enter your code' }).getAttribute('href')).toBe(
      '/invite',
    )
    expect(screen.getByRole('link', { name: 'Import a file' }).getAttribute('href')).toBe('/import')
    expect(refresh).toHaveBeenCalled()
  })

  it('does not ask a coach to find a coach', () => {
    show(events('runner', 'goal'), 'account', true)
    expect(screen.queryByText('Join your coach')).toBeNull()
    expect(screen.getByText('20 coins still to earn')).toBeTruthy()
  })

  it('is gone when everything is done, and without an account', () => {
    show(events('runner', 'goal', 'coach', 'history'))
    show(null, 'browser')
    expect(screen.queryByText('Getting started')).toBeNull()
  })

  it('stays hidden once hidden', () => {
    show(events('runner'))
    fireEvent.click(screen.getByRole('button', { name: 'Hide' }))
    expect(screen.queryByText('Getting started')).toBeNull()
    show(events('runner'))
    expect(screen.queryByText('Getting started')).toBeNull()
  })
})
