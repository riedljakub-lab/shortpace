import type { SupabaseClient } from '@supabase/supabase-js'
import { GARMIN_ON } from '../config/garmin'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  AuthContext,
  type Account,
  type AuthContextValue,
  type CreateResult,
  type SignUpResult,
} from './authContext'
import { todayIso } from '../domain/dates'
import { supabase } from './supabase'

/** Where emailed links lead back to: the app's front door (the router reads what follows `#`). */
function appUrl(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}`
}

function passwordMessage(code: string | undefined): string {
  if (code === 'same_password') return 'Choose a password you haven’t used for this login.'
  if (code === 'weak_password') return 'That password is too weak. Please choose a longer one.'
  return 'We couldn’t change your password. Please try again.'
}

/** The server didn't accept the bot check (expired, or blocked). */
const CAPTCHA_FAILED = 'The check that you’re a person didn’t go through. Please try again.'

function signUpMessage(code: string | undefined): string {
  if (code === 'captcha_failed') return CAPTCHA_FAILED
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
  const [recovering, setRecovering] = useState(false)

  // While creating an account, the new login stays hidden until the account exists. Otherwise
  // the whole app would switch person half-way and the onboarding answers would be gone.
  const creating = useRef(false)
  const sessionUser = useRef<string | null>(null)

  useEffect(() => {
    if (!client) return
    // Fires once with the saved session, then on every login and logout (other tabs too).
    const { data } = client.auth.onAuthStateChange((event, session) => {
      sessionUser.current = session?.user.id ?? null
      if (!creating.current) setUserId(sessionUser.current)
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      if (event === 'SIGNED_OUT') setRecovering(false)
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
                realName: data.real_name ?? '',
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
    async (email: string, password: string, captchaToken?: string) => {
      if (!client) return 'Login isn’t available in this build.'
      const { error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
        ...(captchaToken ? { options: { captchaToken } } : {}),
      })
      if (!error) return null
      // Same words for a wrong email and a wrong password, so nobody can probe who has an account.
      if (error.code === 'captcha_failed') return CAPTCHA_FAILED
      return error.code === 'invalid_credentials'
        ? 'Wrong email or password.'
        : 'We couldn’t log you in. Is the server running? Please try again.'
    },
    [client],
  )

  const signUp = useCallback(
    async (email: string, password: string, captchaToken?: string): Promise<SignUpResult> => {
      if (!client)
        return { error: 'Accounts aren’t available in this build.', needsConfirmation: false }
      // Set before asking: a server without email checks answers with a session straight away,
      // and that new login must stay hidden until the account exists.
      creating.current = true
      const { data, error } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: appUrl(), captchaToken },
      })
      if (error) {
        creating.current = false
        return { error: signUpMessage(error.code), needsConfirmation: false }
      }
      if (data.session) {
        sessionUser.current = data.session.user.id
        return { error: null, needsConfirmation: false }
      }
      creating.current = false
      // Also the answer for an address that already has a login: nobody can probe who does.
      return { error: null, needsConfirmation: true }
    },
    [client],
  )

  const resendConfirmation = useCallback(
    async (email: string, captchaToken?: string) => {
      if (!client) return 'Accounts aren’t available in this build.'
      const { error } = await client.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: { emailRedirectTo: appUrl(), captchaToken },
      })
      if (error?.code === 'captcha_failed') return CAPTCHA_FAILED
      return error ? 'We couldn’t send the email. Please try again in a minute.' : null
    },
    [client],
  )

  const sendReset = useCallback(
    async (email: string, captchaToken?: string) => {
      if (!client) return 'Login isn’t available in this build.'
      const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: appUrl(),
        captchaToken,
      })
      if (error?.code === 'captcha_failed') return CAPTCHA_FAILED
      return error ? 'We couldn’t send the email. Please try again in a minute.' : null
    },
    [client],
  )

  const setNewPassword = useCallback(
    async (password: string) => {
      if (!client) return 'Login isn’t available in this build.'
      const { error } = await client.auth.updateUser({ password })
      if (error) return passwordMessage(error.code)
      setRecovering(false)
      return null
    },
    [client],
  )

  const createAccount = useCallback(
    async (details: object): Promise<CreateResult> => {
      if (!client) return { error: 'Accounts aren’t available in this build.' }
      creating.current = true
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
          nicknameTaken,
        }
      }
      creating.current = false
      setLoaded(null)
      setAttempt((a) => a + 1)
      setUserId(sessionUser.current)
      return { error: null }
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

  const deleteAccount = useCallback(
    async (nickname: string) => {
      if (!client) return 'Accounts aren’t available here.'
      // Garmin must hear that the runner left before the account and its link are gone.
      // The nickname is checked here first, so a typo never disconnects Garmin by itself.
      const mine = loaded?.account?.nickname
      if (GARMIN_ON && mine && nickname.trim().toLowerCase() !== mine.toLowerCase()) {
        return 'That isn’t your nickname. Nothing was deleted.'
      }
      if (GARMIN_ON) {
        const { error: garmin } = await client.functions.invoke('garmin-disconnect', {
          method: 'POST',
        })
        if (garmin)
          return 'We couldn’t disconnect Garmin Connect first. Nothing was deleted. Please try again.'
      }
      const { error } = await client.rpc('delete_my_account', { p_nickname: nickname })
      if (error) {
        return error.code === '22023'
          ? 'That isn’t your nickname. Nothing was deleted.'
          : 'We couldn’t delete your account. Nothing was deleted. Please try again.'
      }
      // The login is gone on the server; forget the session here too.
      await client.auth.signOut({ scope: 'local' })
      return null
    },
    [client, loaded],
  )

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
      signUp,
      resendConfirmation,
      createAccount,
      sendReset,
      recovering,
      setNewPassword,
      leaveOnboarding,
      nicknameFree,
      logOut,
      deleteAccount,
    }),
    [
      status,
      userId,
      account,
      retry,
      logIn,
      signUp,
      resendConfirmation,
      createAccount,
      sendReset,
      recovering,
      setNewPassword,
      leaveOnboarding,
      nicknameFree,
      logOut,
      deleteAccount,
    ],
  )
  return <AuthContext value={value}>{children}</AuthContext>
}
