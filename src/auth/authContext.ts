import { createContext, useContext } from 'react'

export interface Account {
  id: string
  nickname: string
  realName: string
  isCoach: boolean
}

export interface AuthContextValue {
  status: 'loading' | 'out' | 'in' | 'error' | 'unavailable'
  userId: string | null
  /** Ask for the account again after an error. */
  retry: () => void
  /** Null if logged out, or logged in without a finished account. */
  account: Account | null
  /** Resolves to an error message, or null on success. */
  logIn: (email: string, password: string) => Promise<string | null>
  logOut: () => Promise<string | null>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
