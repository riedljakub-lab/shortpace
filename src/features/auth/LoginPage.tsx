import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useAuth } from '../../auth/authContext'
import { CAPTCHA_WAIT, useCaptcha } from '../../auth/captcha'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/form'
import { LogoTile, Slogan } from '../../ui/Logo'
import { Notice } from '../../ui/Notice'
import { plural } from '../import/SkippedList'
import { runLog } from '../../storage/storage'

export function LoginPage() {
  const { status, logIn } = useAuth()
  const deleted = (useLocation().state as { deleted?: boolean } | null)?.deleted === true
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Runs kept in this browser from before accounts existed.
  const [saved] = useState(() => runLog.listRuns().length)
  const captcha = useCaptcha()

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!email.trim() || !password) {
      setError('Enter your email and password.')
      return
    }
    if (!captcha.ready) {
      setError(CAPTCHA_WAIT)
      return
    }
    setBusy(true)
    setError(await logIn(email, password, captcha.token))
    setPassword('') // never keep a password around
    captcha.reset() // a check is good for one try
    setBusy(false)
  }

  // Logged in: straight to your Dashboard. Account details and Log out live in Settings.
  if (status === 'in') return <Navigate to="/" replace />

  return (
    <section className="mx-auto flex max-w-md flex-col gap-4 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:gap-6 sm:p-8">
      <div className="flex items-center gap-4">
        <LogoTile size="lg" />
        <Slogan />
      </div>
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Log in</h1>
      <div role="status" className="empty:absolute">
        {deleted ? <Notice tone="info">Your account is deleted.</Notice> : null}
      </div>
      <div role="alert" className="empty:absolute">
        {error ? <Notice tone="warning">{error}</Notice> : null}
      </div>

      {status === 'loading' ? <p className="text-muted">Checking your login…</p> : null}
      {status === 'unavailable' ? <Notice>Login isn’t available in this build.</Notice> : null}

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
          {captcha.widget}
          <div>
            <Button type="submit" variant="cta" disabled={busy}>
              {busy ? 'Logging in…' : 'Log in'}
            </Button>
          </div>
          <p>
            <a href="#/reset" className="font-semibold text-accent underline">
              Forgot your password?
            </a>
          </p>
          <p>
            {saved ? `This browser has ${plural(saved, 'run')} saved from before. ` : 'New here? '}
            <a href="#/onboarding" className="font-semibold text-accent underline">
              Create an account
            </a>
            {saved ? ' to bring them along.' : null}
          </p>
        </form>
      ) : null}
    </section>
  )
}
