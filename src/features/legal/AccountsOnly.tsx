import { useContext, type ReactNode } from 'react'
import { AuthContext } from '../../auth/authContext'
import { PlaceholderPage } from '../../pages/PlaceholderPage'

/**
 * The privacy notice and terms describe accounts, and carry the real contact details. A build
 * without accounts (the live browser-only site) has nothing to say about them yet, so the pages
 * stay hidden until accounts launch.
 */
export function AccountsOnly({ children }: { children: ReactNode }) {
  const status = useContext(AuthContext)?.status
  return status === undefined || status === 'unavailable' ? (
    <PlaceholderPage title="Page not found" />
  ) : (
    children
  )
}
