import type { SupabaseClient } from '@supabase/supabase-js'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from '../auth/authContext'
import { supabase } from '../auth/supabase'
import { ProfileProvider } from '../profile/ProfileProvider'
import { RunsProvider } from '../runs/RunsProvider'
import { browserStore } from '../storage/storage'
import { Button } from '../ui/Button'
import { WalletProvider } from '../wallet/WalletProvider'
import { loadAccount } from './accountSource'
import { browserSource } from './browserSource'
import { DataContext } from './dataContext'
import type { DataSource } from './dataSource'

function Screen({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="mx-auto mt-16 flex w-[calc(100%-1rem)] max-w-md flex-col gap-4 rounded-2xl bg-canvas p-6 text-ink">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {children}
    </main>
  )
}

type Loaded = { key: string; source: DataSource | null }

/**
 * Decides whose data the app shows, and shows nothing until it is fully loaded.
 * Everything below is rebuilt when the person changes, so one person's runs, half-filled
 * forms or messages can never stay on screen for the next.
 */
export function DataGate({
  children,
  client = supabase,
}: {
  children: ReactNode
  client?: SupabaseClient | null
}) {
  const { status, userId, account, retry, logOut } = useAuth()
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const inAccount = status === 'in' && userId !== null
  const key = `${inAccount ? userId : status}#${attempt}`

  useEffect(() => {
    if (!inAccount || !client) return
    let current = true
    loadAccount(client, userId, browserStore())
      .catch(() => null)
      .then((source) => {
        if (current) setLoaded({ key, source }) // a late answer for someone else is dropped
      })
    return () => {
      current = false
    }
  }, [client, inAccount, userId, key])

  const browser = status === 'out' || status === 'unavailable'
  const local = useMemo(() => (browser ? { key, source: browserSource() } : null), [browser, key])
  const ready = browser ? local : loaded?.key === key ? loaded : null
  const source = ready?.source
  const value = useMemo(
    () => (source ? { source, reload: () => setAttempt((a) => a + 1) } : null),
    [source],
  )

  const leave = (
    <Button variant="secondary" onClick={() => void logOut().then(setLogoutError)}>
      Log out
    </Button>
  )
  const problem = logoutError ? <p className="text-danger">{logoutError}</p> : null

  if (status === 'error' || ready?.source === null) {
    return (
      <Screen title="We can’t reach your data">
        <p role="alert">
          Nothing is lost. Check that you’re online and the server is running, then try again.
        </p>
        {problem}
        <div className="flex flex-wrap gap-3">
          <Button
            variant="cta"
            onClick={() => (status === 'error' ? retry() : setAttempt((a) => a + 1))}
          >
            Try again
          </Button>
          {leave}
        </div>
      </Screen>
    )
  }
  if (!value) {
    return (
      <Screen title="Loading…">
        <p role="status">Getting your data ready.</p>
      </Screen>
    )
  }
  if (inAccount && (!account || !value.source.profile)) {
    return (
      <Screen title="Your account isn’t finished">
        <p>
          This login has no runner profile yet. Creating one in the app comes in a later version.
        </p>
        {problem}
        <div>{leave}</div>
      </Screen>
    )
  }
  return (
    <DataContext key={key} value={value}>
      <ProfileProvider>
        <RunsProvider>
          <WalletProvider>{children}</WalletProvider>
        </RunsProvider>
      </ProfileProvider>
    </DataContext>
  )
}
