import { createContext, useContext } from 'react'

export interface Account {
  id: string
  nickname: string
  realName: string
  isCoach: boolean
}

export interface CreateResult {
  error: string | null
  nicknameTaken?: boolean
}

export interface SignUpResult {
  error: string | null
  /** The login exists but has no session until the emailed link is clicked. */
  needsConfirmation: boolean
}

export interface AuthContextValue {
  status: 'loading' | 'out' | 'in' | 'error' | 'unavailable'
  userId: string | null
  /** Ask for the account again after an error. */
  retry: () => void
  /** Null if logged out, or logged in without a finished account. */
  account: Account | null
  /** Resolves to an error message, or null on success. */
  logIn: (email: string, password: string, captchaToken?: string) => Promise<string | null>
  /** Onboarding's first step: makes the login and emails a link to confirm the address. */
  signUp: (email: string, password: string, captchaToken?: string) => Promise<SignUpResult>
  /** Sends the confirmation link again. Resolves to an error message, or null. */
  resendConfirmation: (email: string, captchaToken?: string) => Promise<string | null>
  /** Onboarding's last step: makes the account for the logged-in login. */
  createAccount: (details: object) => Promise<CreateResult>
  /** Emails a link to choose a new password. Same answer whether or not the address has a login. */
  sendReset: (email: string, captchaToken?: string) => Promise<string | null>
  /** True after someone opened a reset link: the next thing to show is the new-password form. */
  recovering: boolean
  /** Sets the password of the logged-in person (after a reset link). Error message, or null. */
  setNewPassword: (password: string) => Promise<string | null>
  /** Left onboarding half-way: stop hiding a login that was already made. */
  leaveOnboarding: () => void
  /** Can't ask? Then yes: the database has the last word anyway. */
  nicknameFree: (nickname: string) => Promise<boolean>
  logOut: () => Promise<string | null>
  /** Erases the account and the login for good. Needs the nickname typed as it is. Error message, or null. */
  deleteAccount: (nickname: string) => Promise<string | null>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
