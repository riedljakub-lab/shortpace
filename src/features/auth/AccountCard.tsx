import { useContext, useState } from 'react'
import { AuthContext } from '../../auth/authContext'
import { Button } from '../../ui/Button'
import { Notice } from '../../ui/Notice'

/** Who you're logged in as, and the way out. Lives in Settings; shows nothing when logged out. */
export function AccountCard() {
  // Optional: Settings also works without login (browser mode, and in tests).
  const auth = useContext(AuthContext)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (!auth || auth.status !== 'in') return null
  const { account, logOut } = auth

  async function handleLogOut() {
    setBusy(true)
    setError(await logOut())
    setBusy(false)
  }

  return (
    <section
      aria-labelledby="account-heading"
      className="flex flex-col gap-4 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-6"
    >
      <h2 id="account-heading" className="text-xl font-bold tracking-tight">
        Your account
      </h2>
      <div role="alert">{error ? <Notice tone="warning">{error}</Notice> : null}</div>
      {account ? (
        <div>
          <p className="text-lg font-bold wrap-anywhere">{account.nickname}</p>
          <p className="wrap-anywhere text-muted">{account.realName}</p>
          <p className="mt-1">{account.isCoach ? 'Runner and coach' : 'Runner'}</p>
        </div>
      ) : (
        <p>
          You’re logged in, but your account isn’t finished.{' '}
          <a href="#/onboarding" className="font-semibold text-accent underline">
            Finish it now
          </a>
        </p>
      )}
      <div>
        <Button variant="secondary" onClick={() => void handleLogOut()} disabled={busy}>
          {busy ? 'Logging out…' : 'Log out'}
        </Button>
      </div>
    </section>
  )
}
