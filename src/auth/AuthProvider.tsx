import type { SupabaseClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AuthContext, type Account, type AuthContextValue } from './authContext'
import { supabase } from './supabase'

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

  useEffect(() => {
    if (!client) return
    // Fires once with the saved session, then on every login and logout (other tabs too).
    const { data } = client.auth.onAuthStateChange((_event, session) =>
      setUserId(session?.user.id ?? null),
    )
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
    () => ({ status, userId: userId ?? null, account, retry, logIn, logOut }),
    [status, userId, account, retry, logIn, logOut],
  )
  return <AuthContext value={value}>{children}</AuthContext>
}
