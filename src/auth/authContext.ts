import { createContext, useContext } from 'react'

export interface Account {
  id: string
  nickname: string
  realName: string
  isCoach: boolean
}

export interface CreateResult {
  error: string | null
  /** The login now exists, so a retry must not make it again. */
  loginExists: boolean
  nicknameTaken?: boolean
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
  /** Onboarding's last step: makes the login (unless logged in already), then the account. */
  createAccount: (
    details: object,
    login: { email: string; password: string } | null,
  ) => Promise<CreateResult>
  /** Left onboarding half-way: stop hiding a login that was already made. */
  leaveOnboarding: () => void
  /** Can't ask? Then yes: the database has the last word anyway. */
  nicknameFree: (nickname: string) => Promise<boolean>
  logOut: () => Promise<string | null>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
