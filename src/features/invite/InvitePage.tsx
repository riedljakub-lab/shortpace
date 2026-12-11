import { ACCOUNTS_KEEP_HEART_RATE } from '../../config/privacy'
import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useAuth } from '../../auth/authContext'
import { useChat } from '../../chat/chatContext'
import { useData } from '../../data/dataContext'
import type { InviteDesk, InviteStatus } from '../../data/inviteDesk'
import { useLoad } from '../../data/useLoad'
import { Button } from '../../ui/Button'
import { Notice } from '../../ui/Notice'
import { cleanCode, pendingCode } from './code'
import { CodeForm } from './CodeForm'
import { YourCoach } from './YourCoach'

const LINK = 'font-semibold text-accent underline underline-offset-4'

const PROBLEM: Record<Exclude<InviteStatus, 'ok' | 'accepted' | 'has-coach'>, string> = {
  own: 'This is your own invitation. Send it to the runner you want to coach.',
  used: 'This invitation was already used. Ask your coach for a new one.',
  cancelled: 'This invitation is no longer valid. Ask your coach for a new one.',
  expired: 'This invitation has expired. Ask your coach for a new one.',
  'not-found': 'We don’t know this code. Check it, or ask your coach for a new one.',
  'too-many': 'That were too many wrong codes. Please try again in an hour.',
  'no-account': 'Finish your account first, then open the invitation again.',
}

/** Where a link or a typed code leads. */
export function InvitePage() {
  const code = cleanCode(useParams().code ?? '')
  const { status, account } = useAuth()
  const { source } = useData()
  return (
    <section className="flex max-w-2xl flex-col gap-6">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        Invitation from a coach
      </h1>
      {status === 'unavailable' ? (
        <p>Coaching needs accounts, which this build doesn’t have.</p>
      ) : status !== 'in' || !account || !source.invites ? (
        <LoginFirst code={code} unfinished={status === 'in'} />
      ) : code ? (
        // Another code is another invitation: nothing may carry over, least of all a consent.
        <Accept key={code} code={code} desk={source.invites} />
      ) : (
        <CodeForm />
      )}
    </section>
  )
}

function LoginFirst({ code, unfinished }: { code: string; unfinished: boolean }) {
  const keep = () => {
    if (code) pendingCode.set(code)
  }
  return (
    <div className="flex flex-col gap-4">
      <p>
        {unfinished
          ? 'Finish your account first. Then you’ll see who invites you and what they would see.'
          : 'Log in or create an account first. Then you’ll see who invites you and what they would see. Nothing is shared until you accept.'}
      </p>
      <div className="flex flex-wrap gap-4">
        {unfinished ? null : (
          <Link to="/login" onClick={keep} className={LINK}>
            Log in
          </Link>
        )}
        <Link to="/onboarding" onClick={keep} className={LINK}>
          {unfinished ? 'Finish your account' : 'Create an account'}
        </Link>
      </div>
    </div>
  )
}

function Accept({ code, desk }: { code: string; desk: InviteDesk }) {
  const { refresh } = useChat()
  const loaded = useLoad(code, () => desk.preview(code))
  // What accepting answered; asking again (after ending a coaching) starts over.
  const [answer, setAnswer] = useState<InviteStatus | null>(null)
  const invite = loaded.data && answer ? { ...loaded.data, status: answer } : loaded.data
  const [consent, setConsent] = useState(false)
  const [consentError, setConsentError] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const working = useRef(false)
  const mounted = useRef(true)
  const box = useRef<HTMLInputElement>(null)

  useEffect(() => {
    mounted.current = true
    pendingCode.clear() // it's in the address now
    return () => {
      mounted.current = false
    }
  }, [])

  async function accept() {
    if (working.current) return
    if (!consent) {
      setConsentError(true)
      box.current?.focus()
      return
    }
    working.current = true
    setBusy(true)
    setProblem(null)
    const result = await desk.accept(code).catch(() => 'failed' as const)
    working.current = false
    if (!mounted.current) return
    setBusy(false)
    if (result === 'failed') {
      setProblem('We couldn’t reach the server. Please try again: accepting twice does no harm.')
      return
    }
    setAnswer(result)
    if (result === 'accepted') void refresh()
  }

  if (loaded.failed) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert">We can’t reach the server. The invitation is still valid.</p>
        <Button onClick={loaded.reload}>Try again</Button>
      </div>
    )
  }
  if (!invite) return <p role="status">Loading…</p>

  const name = invite.coach?.nickname ?? 'Your coach'
  if (invite.status === 'accepted') {
    return (
      <div role="status" className="flex flex-col gap-4">
        <p className="text-lg wrap-anywhere">
          <strong>{name}</strong> is your coach now.
        </p>
        <p className="flex flex-wrap gap-4">
          <Link to="/messages" className={LINK}>
            Write a message
          </Link>
          <Link to="/plan" className={LINK}>
            See your plan
          </Link>
        </p>
      </div>
    )
  }
  if (invite.status === 'has-coach') {
    return (
      <div className="flex flex-col gap-4">
        <p className="wrap-anywhere">
          <strong>{name}</strong> invites you, but you can have only one coach at a time.
        </p>
        <YourCoach
          desk={desk}
          onEnded={() => {
            setAnswer(null)
            loaded.reload()
          }}
        />
      </div>
    )
  }
  if (invite.status !== 'ok') {
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="warning">{PROBLEM[invite.status]}</Notice>
        {invite.status === 'not-found' ? <CodeForm /> : null}
        <p>
          <Link to="/plan" className={LINK}>
            Back to your plan
          </Link>
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-lg wrap-anywhere">
        <strong>{name}</strong> {invite.coach?.realName ? `(${invite.coach.realName}) ` : ''}wants
        to coach you.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-hairline bg-surface shadow-card p-5">
          <h2 className="font-bold">Your coach will see</h2>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
            <li>Your real name, nickname and runner</li>
            <li>Race category, birth year and goal</li>
            <li>
              All your runs, old ones too: distance, time, climbing and notes
              {ACCOUNTS_KEEP_HEART_RATE ? ', heart rate' : ''}
            </li>
            <li>Your plan</li>
          </ul>
          <h2 className="mt-4 font-bold">Your coach can</h2>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
            <li>Change your plan from today on</li>
            <li>Write and send you voice messages</li>
          </ul>
        </div>
        <div className="rounded-xl border border-hairline bg-surface shadow-card p-5">
          <h2 className="font-bold">Your coach won’t see</h2>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5">
            <li>Your email and password</li>
            <li>XP, coins, purchases, badges and streaks</li>
            <li>Messages with a former coach</li>
          </ul>
          <h2 className="mt-4 font-bold">Your squad will see</h2>
          <p className="mt-2">
            The coach’s other runners see your nickname and runner, nothing else. You can hide
            yourself in Settings.
          </p>
          <p className="mt-4">You can end it any time in Settings. Access stops at once.</p>
        </div>
      </div>

      <div>
        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input
            ref={box}
            type="checkbox"
            checked={consent}
            aria-invalid={consentError ? true : undefined}
            aria-describedby={consentError ? 'consent-error' : undefined}
            onChange={(e) => {
              setConsent(e.target.checked)
              setConsentError(false)
            }}
            className="mt-1 size-5 shrink-0 accent-accent"
          />
          <span className="min-w-0 font-medium wrap-anywhere">
            I agree that {name} sees this data
            {ACCOUNTS_KEEP_HEART_RATE ? ', including my heart rate,' : ''} to coach me.
          </span>
        </label>
        {consentError ? (
          <p id="consent-error" className="text-sm font-medium text-danger">
            Tick the box if you agree. Otherwise choose “Not now”.
          </p>
        ) : null}
      </div>
      <div role="alert" className="empty:hidden">
        {problem ? <Notice tone="warning">{problem}</Notice> : null}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button variant="cta" onClick={() => void accept()} disabled={busy}>
          {busy ? 'One moment…' : 'Accept'}
        </Button>
        <Link to="/" className={LINK}>
          Not now
        </Link>
      </div>
    </div>
  )
}
