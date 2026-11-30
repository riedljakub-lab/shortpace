import { useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/authContext'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/form'
import { Notice } from '../../ui/Notice'

export function LoginPage() {
  const { status, account, logIn, logOut } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!email.trim() || !password) {
      setError('Enter your email and password.')
      return
    }
    setBusy(true)
    setError(await logIn(email, password))
    setPassword('') // never keep a password around
    setBusy(false)
  }

  async function handleLogOut() {
    setBusy(true)
    setError(await logOut())
    setBusy(false)
  }

  return (
    <section className="mx-auto flex max-w-md flex-col gap-6">
      <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
        {status === 'in' ? 'Your account' : 'Log in'}
      </h1>
      <div role="alert">{error ? <Notice tone="warning">{error}</Notice> : null}</div>

      {status === 'loading' ? <p className="text-muted">Checking your login…</p> : null}
      {status === 'unavailable' ? <Notice>Login isn’t available in this build.</Notice> : null}

      {status === 'in' ? (
        <>
          {account ? (
            <div>
              <p className="text-xl font-bold">{account.nickname}</p>
              <p className="text-muted">{account.realName}</p>
              <p className="mt-2">{account.isCoach ? 'Runner and coach' : 'Runner'}</p>
            </div>
          ) : (
            <p>You’re logged in, but this login has no runner account yet.</p>
          )}
          <p className="text-muted">
            Your profile and runs are saved in your account. Shop purchases stay in this browser for
            now.
          </p>
          <div>
            <Button variant="secondary" onClick={() => void handleLogOut()} disabled={busy}>
              Log out
            </Button>
          </div>
        </>
      ) : null}

      {status === 'out' ? (
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col gap-4">
          <TextField
            id="email"
            label="Email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <TextField
            id="password"
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <div>
            <Button type="submit" variant="cta" disabled={busy}>
              {busy ? 'Logging in…' : 'Log in'}
            </Button>
          </div>
        </form>
      ) : null}
    </section>
  )
}
