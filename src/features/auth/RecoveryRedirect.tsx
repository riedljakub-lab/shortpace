import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAuth } from '../../auth/authContext'

/** Opening the reset link logs you in; the next thing to see is the new-password form. */
export function RecoveryRedirect() {
  const { recovering } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    if (recovering && pathname !== '/reset') void navigate('/reset', { replace: true })
  }, [recovering, pathname, navigate])
  return null
}
