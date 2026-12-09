import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { InviteDesk, OpenInvitation } from '../../data/inviteDesk'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/form'
import { Notice } from '../../ui/Notice'
import { useLoad } from '../../data/useLoad'
import { inviteLink, showCode } from '../invite/code'

const day = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))

/** The coach makes a code, sends it however they like, and can take it back until it's used. */
export function InviteRunner({ desk }: { desk: InviteDesk }) {
  const [label, setLabel] = useState('')
  const [created, setCreated] = useState<{ code: string; label: string; expiresAt: string } | null>(
    null,
  )
  const [message, setMessage] = useState<{ tone: 'info' | 'warning'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const working = useRef(false)
  const mounted = useRef(true)

  const { data: list, failed: listFailed, reload } = useLoad('invitations', () => desk.open())

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    if (working.current) return
    const name = label.trim()
    if (name.length > 60) {
      setMessage({ tone: 'warning', text: 'Keep the note under 60 characters.' })
      return
    }
    working.current = true
    setBusy(true)
    setMessage(null)
    const result = await desk.create(name).catch(() => 'failed' as const)
    working.current = false
    if (!mounted.current) return
    setBusy(false)
    if (result === 'too-many') {
      setMessage({
        tone: 'warning',
        text: 'You have 20 open invitations. Cancel one to make room.',
      })
    } else if (result === 'failed') {
      setMessage({ tone: 'warning', text: 'We couldn’t make a code. Please try again.' })
    } else {
      setCreated({ ...result, label: name })
      setLabel('')
      reload()
    }
  }

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text)
      setMessage({ tone: 'info', text: `${what} copied.` })
    } catch {
      setMessage({
        tone: 'warning',
        text: `Copying didn’t work. Select the ${what.toLowerCase()} and copy it by hand.`,
      })
    }
  }

  async function cancel(invitation: OpenInvitation) {
    const ok = await desk.cancel(invitation.id).catch(() => false)
    if (!mounted.current) return
    if (ok) {
      setCreated(null)
      setMessage({ tone: 'info', text: 'Invitation cancelled.' })
      reload()
    } else {
      setMessage({
        tone: 'warning',
        text: 'We couldn’t cancel it. It still works; please try again.',
      })
    }
  }

  return (
    <section
      aria-labelledby="invite-heading"
      className="flex max-w-2xl flex-col gap-4 rounded-xl border border-hairline bg-surface shadow-card p-5"
    >
      <h2 id="invite-heading" className="text-xl font-bold tracking-tight">
        Invite a runner
      </h2>
      <form
        onSubmit={(e) => void handleCreate(e)}
        noValidate
        className="flex flex-col items-start gap-3"
      >
        <TextField
          id="invite-label"
          label="For whom (optional)"
          hint="A note for you. The runner doesn’t see it."
          autoComplete="off"
          value={label}
          onChange={(e) => {
            setLabel(e.target.value)
            setMessage(null)
          }}
        />
        <Button type="submit" disabled={busy}>
          {busy ? 'One moment…' : 'Create a code'}
        </Button>
      </form>

      <div role="status" className="empty:hidden">
        {message ? <Notice tone={message.tone}>{message.text}</Notice> : null}
      </div>

      {created ? (
        <div className="flex flex-col gap-3 rounded-xl bg-canvas p-4">
          <p className="wrap-anywhere">
            Send this to {created.label || 'your runner'}. It works once, until{' '}
            {day(created.expiresAt)}. <strong>You see it only now.</strong>
          </p>
          <p className="text-3xl font-bold tracking-widest select-all">{showCode(created.code)}</p>
          <p className="text-sm break-all text-muted select-all">{inviteLink(created.code)}</p>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => void copy(inviteLink(created.code), 'Link')}>
              Copy link
            </Button>
            <Button variant="secondary" onClick={() => void copy(showCode(created.code), 'Code')}>
              Copy code
            </Button>
          </div>
        </div>
      ) : null}

      {listFailed ? (
        <div className="flex flex-col items-start gap-2">
          <p role="alert">We couldn’t load your open invitations.</p>
          <Button variant="secondary" onClick={reload}>
            Try again
          </Button>
        </div>
      ) : null}
      {list?.length ? (
        <ul aria-label="Open invitations" className="flex flex-col gap-2">
          {list.map((i) => (
            <li
              key={i.id}
              className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2"
            >
              <span className="min-w-0 wrap-anywhere">
                <strong>{i.label || 'No note'}</strong>{' '}
                <span className="text-sm text-muted">
                  {i.expired ? 'expired' : 'until'} {day(i.expiresAt)}
                </span>
              </span>
              {i.expired ? null : (
                <Button
                  variant="ghost"
                  className="px-2"
                  aria-label={`Cancel invitation: ${i.label || 'no note'}, until ${day(i.expiresAt)}`}
                  onClick={() => void cancel(i)}
                >
                  Cancel
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
