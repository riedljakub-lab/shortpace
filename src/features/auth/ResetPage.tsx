import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/authContext'
import { CAPTCHA_WAIT, useCaptcha } from '../../auth/captcha'
import { passwordError } from '../../auth/password'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/form'
import { Notice } from '../../ui/Notice'

const CARD =
  'mx-auto flex max-w-md flex-col gap-6 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-8'

/** Asks for the email address. The answer is the same whether or not it has a login. */
function AskForLink() {
  const { sendReset } = useAuth()
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const captcha = useCaptcha()

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Enter your email address.')
      return
    }
    if (!captcha.ready) {
      setError(CAPTCHA_WAIT)
      return
    }
    setBusy(true)
    const problem = await sendReset(email, captcha.token)
    captcha.reset()
    setError(problem)
    setSent(!problem)
    setBusy(false)
  }

  return (
    <section className={CARD}>
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        Forgot your password?
      </h1>
      <div role="alert" className="empty:absolute">
        {error ? <Notice tone="warning">{error}</Notice> : null}
      </div>
      {sent ? (
        <div role="status" className="flex flex-col gap-3">
          <p>
            If <strong>{email.trim()}</strong> has a login, we sent a link to choose a new password.
            It can take a minute; look in spam too.
          </p>
          <p>
            <Link to="/login" className="font-semibold text-accent underline">
              Back to log in
            </Link>
          </p>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col gap-4">
          <p className="text-muted">Enter your email and we’ll send you a link.</p>
          <TextField
            id="email"
            label="Email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {captcha.widget}
          <div>
            <Button type="submit" variant="cta" disabled={busy}>
              {busy ? 'Sending…' : 'Send me a link'}
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}

/** Shown after someone opened the link in their email: they are logged in and choose a password. */
function ChoosePassword() {
  const { setNewPassword } = useAuth()
  const [password, setPassword] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>()
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const problem = passwordError(password)
    setFieldError(problem)
    if (problem) return
    setBusy(true)
    const failed = await setNewPassword(password)
    setPassword('') // never keep a password around
    setError(failed)
    setDone(!failed)
    setBusy(false)
  }

  return (
    <section className={CARD}>
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        Choose a new password
      </h1>
      <div role="alert" className="empty:absolute">
        {error ? <Notice tone="warning">{error}</Notice> : null}
      </div>
      {done ? (
        <div role="status" className="flex flex-col gap-3">
          <p>Your password is changed. You’re logged in.</p>
          <p>
            <Link to="/" className="font-semibold text-accent underline">
              Continue
            </Link>
          </p>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col gap-4">
          <TextField
            id="new-password"
            label="New password"
            hint="At least 10 characters, with letters and numbers."
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              setFieldError(undefined)
            }}
            error={fieldError}
          />
          <div>
            <Button type="submit" variant="cta" disabled={busy}>
              {busy ? 'Saving…' : 'Save password'}
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}

/** One address for both halves: asking for the link, and choosing the password after it. */
export function ResetPage() {
  const { status, recovering } = useAuth()
  // Saving the password ends "recovering", but its "Your password is changed" must stay on screen.
  const [choosing, setChoosing] = useState(recovering)
  if (recovering && !choosing) setChoosing(true)
  if (status === 'unavailable') {
    return (
      <section className={CARD}>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
          Forgot your password?
        </h1>
        <Notice>Login isn’t available in this build.</Notice>
      </section>
    )
  }
  return choosing ? <ChoosePassword /> : <AskForLink />
}
