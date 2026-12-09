import type { SupabaseClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AuthContext, type Account, type AuthContextValue, type CreateResult } from './authContext'
import { todayIso } from '../domain/dates'
import { supabase } from './supabase'

function signUpMessage(code: string | undefined): string {
  if (code === 'user_already_exists' || code === 'email_exists') {
    return 'There’s already a login with this email. Log in instead.'
  }
  if (code === 'weak_password') return 'That password is too weak. Please choose a longer one.'
  if (code === 'email_address_invalid' || code === 'validation_failed') {
    return 'That email address doesn’t work. Please check it.'
  }
  return 'We couldn’t create your login. Is the server running? Please try again.'
}

/** Knows who is logged in. Supabase keeps and refreshes the session. */
export function AuthProvider({
  children,
  client = supabase,
}: {
  children: ReactNode
  client?: SupabaseClient | null
}) {
  // undefined = not known yet, null = logged out
  const [userId, setUserId] = useState<string | null | undefined>(undefined)
  const [loaded, setLoaded] = useState<{
    userId: string
    account: Account | null
    failed: boolean
  } | null>(null)
  const [attempt, setAttempt] = useState(0)

  // While creating an account, the new login stays hidden until the account exists. Otherwise
  // the whole app would switch person half-way and the onboarding answers would be gone.
  const creating = useRef(false)
  const sessionUser = useRef<string | null>(null)

  useEffect(() => {
    if (!client) return
    // Fires once with the saved session, then on every login and logout (other tabs too).
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      sessionUser.current = session?.user.id ?? null
      if (!creating.current) setUserId(sessionUser.current)
    })
    return () => data.subscription.unsubscribe()
  }, [client])

  useEffect(() => {
    if (!client || !userId) return
    let current = true // ignore a late answer for a previous user
    void client
      .from('account')
      .select('id, nickname, real_name, is_coach')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!current) return
        setLoaded({
          userId,
          failed: Boolean(error), // an unreachable server is not the same as "no account"
          account: data
            ? {
                id: data.id,
                nickname: data.nickname,
                realName: data.real_name,
                isCoach: data.is_coach,
              }
            : null,
        })
      })
    return () => {
      current = false
    }
  }, [client, userId, attempt])

  const retry = useCallback(() => {
    setLoaded(null)
    setAttempt((a) => a + 1)
  }, [])

  const logIn = useCallback(
    async (email: string, password: string) => {
      if (!client) return 'Login isn’t available in this build.'
      const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
      if (!error) return null
      // Same words for a wrong email and a wrong password, so nobody can probe who has an account.
      return error.code === 'invalid_credentials'
        ? 'Wrong email or password.'
        : 'We couldn’t log you in. Is the server running? Please try again.'
    },
    [client],
  )

  const createAccount = useCallback(
    async (
      details: object,
      login: { email: string; password: string } | null,
    ): Promise<CreateResult> => {
      if (!client) {
        return { error: 'Accounts aren’t available in this build.', loginExists: false }
      }
      creating.current = true
      if (login && !sessionUser.current) {
        const { data, error } = await client.auth.signUp({
          email: login.email.trim(),
          password: login.password,
        })
        if (error || !data.session) {
          creating.current = false
          return { error: signUpMessage(error?.code), loginExists: false }
        }
        sessionUser.current = data.session.user.id
      }
      const { error } = await client.rpc('create_account', {
        p: details,
        p_today: todayIso(),
      })
      if (error) {
        // `creating` stays on: the person is still in onboarding and can try again.
        const nicknameTaken = error.code === '23505'
        return {
          error: nicknameTaken
            ? 'That nickname was just taken. Please choose another.'
            : 'We couldn’t create your account. Your answers are still here; please try again.',
          loginExists: true,
          nicknameTaken,
        }
      }
      creating.current = false
      setLoaded(null)
      setAttempt((a) => a + 1)
      setUserId(sessionUser.current)
      return { error: null, loginExists: true }
    },
    [client],
  )

  const leaveOnboarding = useCallback(() => {
    if (!creating.current) return
    creating.current = false
    setUserId(sessionUser.current)
  }, [])

  const nicknameFree = useCallback(
    async (nickname: string) => {
      if (!client) return true
      const { data, error } = await client.rpc('nickname_free', { p_nickname: nickname })
      return Boolean(error) || data !== false
    },
    [client],
  )

  const logOut = useCallback(async () => {
    if (!client) return null
    const { error } = await client.auth.signOut({ scope: 'local' })
    return error ? 'We couldn’t log you out. Please try again.' : null
  }, [client])

  // Never show the previous user's account while the next one loads.
  const ready = Boolean(userId) && loaded?.userId === userId
  let status: AuthContextValue['status'] = 'loading'
  if (!client) status = 'unavailable'
  else if (userId === null) status = 'out'
  else if (ready) status = loaded?.failed ? 'error' : 'in'
  const account = ready && loaded ? loaded.account : null

  const value = useMemo(
    () => ({
      status,
      userId: userId ?? null,
      account,
      retry,
      logIn,
      createAccount,
      leaveOnboarding,
      nicknameFree,
      logOut,
    }),
    [status, userId, account, retry, logIn, createAccount, leaveOnboarding, nicknameFree, logOut],
  )
  return <AuthContext value={value}>{children}</AuthContext>
}
