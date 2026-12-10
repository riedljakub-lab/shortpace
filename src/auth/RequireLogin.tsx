import { Navigate, Outlet } from 'react-router'
import { useAuth } from './authContext'

/**
 * Where accounts exist, the app is for logged-in people: logged out, you land on Log in (which links
 * to Create an account). Builds without accounts (local, no backend) keep the browser-only app.
 */
export function RequireLogin() {
  const { status } = useAuth()
  return status === 'out' ? <Navigate to="/login" replace /> : <Outlet />
}
