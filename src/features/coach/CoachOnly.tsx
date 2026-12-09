import { Navigate, Outlet } from 'react-router'
import { useAuth } from '../../auth/authContext'
import { useData } from '../../data/dataContext'

/** Hides the screens from non-coaches. The data itself is protected in the database. */
export function CoachOnly() {
  const { account } = useAuth()
  const { source } = useData()
  return account?.isCoach && source.coach ? <Outlet /> : <Navigate to="/" replace />
}
