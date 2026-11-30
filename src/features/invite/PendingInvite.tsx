import { Navigate, useLocation } from 'react-router'
import { useAuth } from '../../auth/authContext'
import { pendingCode } from './code'

/** Once someone is fully logged in, brings them back to the invitation they came for. */
export function PendingInvite() {
  const { status, account } = useAuth()
  const { pathname } = useLocation()
  const code = pendingCode.get()
  if (!code || status !== 'in' || !account || pathname.startsWith('/invite')) return null
  return <Navigate to={`/invite/${code}`} replace />
}
