import { useState } from 'react'
import { useAuth } from '../../auth/authContext'
import { CAPTCHA_WAIT, useCaptcha } from '../../auth/captcha'
import { Button } from '../../ui/Button'
import { Notice } from '../../ui/Notice'

/** Shown after sign-up until the link in the email is clicked (here or in another tab). */
export function CheckEmail({ email, onChangeEmail }: { email: string; onChangeEmail: () => void }) {
  const { resendConfirmation } = useAuth()
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const captcha = useCaptcha()

  async function resend() {
    if (!captcha.ready) {
      setProblem(CAPTCHA_WAIT)
      return
    }
    setBusy(true)
    setSent(false)
    const error = await resendConfirmation(email, captcha.token)
    captcha.reset()
    setProblem(error)
    setSent(!error)
    setBusy(false)
  }

  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-6 rounded-xl border border-hairline bg-surface p-5 shadow-card sm:p-8">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        Check your email
      </h1>
      <p>
        We sent a link to <strong>{email}</strong>. Open it in this browser to confirm your address;
        your runner questions start right after. It can take a minute.
      </p>
      <p className="text-muted">
        Nothing arrived? Look in your spam folder. Already confirmed, already have a login, or the
        link opened in another browser?{' '}
        <a href="#/login" className="font-semibold text-accent underline">
          Log in
        </a>{' '}
        instead.
      </p>
      <div role="status" className="empty:absolute">
        {sent ? <Notice>We sent it again.</Notice> : null}
      </div>
      <div role="alert" className="empty:absolute">
        {problem ? <Notice tone="warning">{problem}</Notice> : null}
      </div>
      {captcha.widget}
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => void resend()} disabled={busy}>
          {busy ? 'Sending…' : 'Send it again'}
        </Button>
        <Button variant="secondary" onClick={onChangeEmail}>
          Use a different email
        </Button>
      </div>
    </section>
  )
}
