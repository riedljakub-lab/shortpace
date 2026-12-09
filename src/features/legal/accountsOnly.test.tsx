import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { AuthContext, type AuthContextValue } from '../../auth/authContext'
import { AppShell } from '../../layout/AppShell'
import { AccountsOnly } from './AccountsOnly'

const withStatus = (status: string, ui: React.ReactElement) => (
  <AuthContext value={{ status, account: null } as unknown as AuthContextValue}>
    <MemoryRouter>{ui}</MemoryRouter>
  </AuthContext>
)

describe('the legal pages and footer wait for accounts', () => {
  it('say "Page not found" in a build without accounts', () => {
    render(withStatus('unavailable', <AccountsOnly>the notice</AccountsOnly>))
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.queryByText('the notice')).not.toBeInTheDocument()
  })

  it('show the page where accounts exist', () => {
    render(withStatus('out', <AccountsOnly>the notice</AccountsOnly>))
    expect(screen.getByText('the notice')).toBeInTheDocument()
  })

  it('keep the footer links away without accounts, and show them with', () => {
    const { unmount } = render(withStatus('unavailable', <AppShell />))
    expect(screen.queryByRole('link', { name: 'Privacy' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Terms' })).not.toBeInTheDocument()
    unmount()
    render(withStatus('out', <AppShell />))
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms')
  })
})
